// Cloth that hangs and swings: skirts, sash ends, turban tails. The tailor's models carry chains of bones for them
// (`skirt3_0`, `skirt3_1`...); each joint below the first is a small weight on a string that falls, lags behind the
// body, springs back towards how it was cut, and is pushed aside by the legs.
import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three';

const CHAIN = /^(skirt|sash|tail)(\d*)_(\d)$/;
const GRAVITY = -9.8;
const STEP = 1 / 90;
const MAX_STEPS = 4;
/** Farther than this (m) in one frame is a teleport: the cloth starts again from rest. */
const JUMP = 1.5;
/**
 * By kind of cloth: pull back to the cut shape (1/s²); share of its motion against the body kept per step; share of the
 * body's own speed lost to the air per step; and how far it may swing from how it was cut, rad (a lifted leg may carry it
 * further). A turban's tail hangs behind him: `ahead` is how far it may come forward of where it is sewn on, m (to the ear).
 * `over`: how high it lies on a leg, m, because between two joints it hangs lower than at them; `carried`: the farthest a
 * lifted leg takes it from how it was cut, rad. A sash's end lies on the skirt and goes all the way over a bent thigh.
 */
const NATURE = {
  skirt: { spring: 95, keep: 0.93, air: 0.03, swing: 0.6, ahead: Infinity, over: 0.03, carried: 1.7 },
  sash: { spring: 40, keep: 0.94, air: 0.02, swing: 0.7, ahead: Infinity, over: 0.045, carried: 2.2 },
  tail: { spring: 45, keep: 0.93, air: 0.025, swing: 0.65, ahead: 0.08, over: 0, carried: 0 },
} as const;
/** Legs in their cloth, metres, and how far down each skirt panel they are felt. */
const THIGH = 0.105;
const SHIN = 0.085;
/** Panels this much wider than the leg still feel it: cloth stretches across from one to the next. */
const SPAN = 1.8;
const FELT_AT = [0.35, 0.7, 1] as const;
/** A leg felt nearer the belt than this moves the hem no more than one felt here, or a thigh would flip the whole panel. */
const LEVER = 0.6;

/** Standing, cloth falls the way it was cut. Once the trunk's rise (1 upright, 0 flat) drops through this, it sinks to the ground. */
const LAID = [0.55, 0.25] as const;
/** What is left of the pull to the cut shape on a body that lies, how much farther the cloth may fall, rad, and how thick it lies, m. */
const LIMP = 0.06;
const SLUMP = 1.4;
const LAYER = 0.015;
/** Hips or neck that move farther than this against his feet in one frame, m and m/s, were put there, not thrown: the cloth starts again from rest. */
const PUT = { least: 0.25, speed: 6 };
/** Steps in which cloth that starts again on a man who lies falls to the ground, before anyone sees it. */
const SETTLE = 120;

interface Link {
  readonly bone: Object3D;
  /** Rest rotation, and the next joint's rest offset, in this bone's own frame. */
  readonly rest: Quaternion;
  readonly offset: Vector3;
  readonly length: number;
  readonly at: Vector3;
  readonly before: Vector3;
  /** Where it hung from last frame. */
  readonly from: Vector3;
}

interface Chain {
  readonly kind: keyof typeof NATURE;
  readonly links: Link[];
  /** Which way is out from the body here, in the parent bone's frame. */
  readonly outward: Vector3;
}

const ANCHOR = new Vector3();
const TARGET = new Vector3();
const KEPT = new Vector3();
const TIP = new Vector3();
const AXIS = new Vector3();
const FROM = new Vector3();
const LINK_TURN = new Quaternion();
const PARENT_TURN = new Quaternion();
const SWING = new Quaternion();
const SCRATCH = new Quaternion();
const SCALE = new Vector3();
const OUT = new Vector3();
const SIDE = new Vector3();
const CARRIED = new Vector3();
const TOP = new Vector3();
const BACK = new Vector3();
const CUT_WAY = new Vector3();
const LOCAL = new Matrix4();
const CUT = new Matrix4();
const WORLD = new Matrix4();

export class HangingCloth {
  private readonly chains: Chain[] = [];
  private readonly legs: { from: Object3D; to: Object3D; radius: number }[] = [];
  private readonly origin = new Vector3(Infinity, 0, 0);
  private readonly root: Object3D;
  private readonly trunk: readonly Object3D[];
  /** His hips and neck as seen from where he stands, at the last frame. */
  private readonly was = [new Vector3(), new Vector3()];
  /** 0 on his feet, 1 on the ground. */
  private laid = 0;
  private owed = 0;

  constructor(root: Object3D) {
    this.root = root;
    this.trunk = ['pelvis', 'neck_01'].map((b) => root.getObjectByName(b)).filter((b) => b !== undefined);
    const joints = new Map<string, Object3D[]>();
    root.traverse((o) => {
      const m = CHAIN.exec(o.name);
      if (m) (joints.get(m[1] + m[2]) ?? joints.set(m[1] + m[2], []).get(m[1] + m[2])!)[Number(m[3])] = o;
    });
    for (const [name, bones] of joints) {
      const kind = name.replace(/\d+$/, '') as keyof typeof NATURE;
      const outward = bones[bones.length - 1].getWorldPosition(new Vector3()).sub(root.getWorldPosition(new Vector3())).setY(0).normalize();
      this.chains.push({ kind, links: bones.slice(0, -1).map((bone, i) => link(bone, bones[i + 1])), outward });
    }
    for (const side of ['l', 'r']) {
      const [thigh, calf, foot] = ['thigh', 'calf', 'foot'].map((b) => root.getObjectByName(`${b}_${side}`));
      if (thigh && calf && foot) this.legs.push({ from: thigh, to: calf, radius: THIGH }, { from: calf, to: foot, radius: SHIN });
    }
  }

  /** Call once a frame after the body has been posed and its world matrices are up to date. */
  update(dt: number): void {
    if (this.chains.length === 0) return;
    ANCHOR.setFromMatrixPosition(this.root.matrixWorld);
    const travelled = ANCHOR.distanceTo(this.origin) > JUMP;
    this.origin.copy(ANCHOR);
    const put = this.followTrunk(PUT.least + PUT.speed * dt);
    const fresh = travelled || put;
    this.owed = fresh ? 0 : Math.min(this.owed + dt, STEP * MAX_STEPS);
    let steps = Math.floor(this.owed / STEP);
    this.owed -= steps * STEP;
    if (fresh && this.laid > 0) steps = SETTLE;
    for (const chain of this.chains) this.swing(chain, steps, fresh, dt);
  }

  /** Notes how flat he lies; true if his hips or neck have moved more than `most`. */
  private followTrunk(most: number): boolean {
    if (this.trunk.length < 2) return false;
    let put = false;
    this.trunk.forEach((bone, i) => {
      const at = TIP.setFromMatrixPosition(bone.matrixWorld).sub(this.origin);
      put ||= at.distanceTo(this.was[i]) > most;
      this.was[i].copy(at);
    });
    const [hips, neck] = this.was;
    this.laid = 1 - MathUtils.smoothstep(Math.abs(TIP.subVectors(neck, hips).normalize().y), LAID[1], LAID[0]);
    return put;
  }

  private swing({ kind, links, outward }: Chain, steps: number, fresh: boolean, dt: number): void {
    const nature = NATURE[kind];
    const spring = nature.spring * MathUtils.lerp(1, LIMP, this.laid);
    const slump = SLUMP * this.laid;
    const parent = links[0].bone.parent!;
    WORLD.copy(parent.matrixWorld);
    CUT.copy(WORLD);
    OUT.copy(outward).transformDirection(WORLD);
    BACK.copy(OUT).setY(0).normalize();
    const top = TOP.copy(links[0].bone.position).applyMatrix4(WORLD);
    for (const l of links) {
      // Where the cut of the cloth would put this joint and the next, given the joint above.
      WORLD.multiply(LOCAL.compose(l.bone.position, l.rest, l.bone.scale));
      CUT.multiply(LOCAL);
      CUT_WAY.copy(l.offset).transformDirection(CUT);
      WORLD.decompose(ANCHOR, LINK_TURN, SCALE);
      TARGET.copy(l.offset).applyMatrix4(WORLD);
      const length = l.length * SCALE.y;
      if (fresh) { l.at.copy(TARGET); l.before.copy(TARGET); l.from.copy(ANCHOR); }
      CARRIED.subVectors(ANCHOR, l.from).multiplyScalar(STEP / Math.max(dt, STEP / 2));
      l.from.copy(ANCHOR);
      for (let i = 0; i < steps; i++) {
        KEPT.copy(l.at);
        TIP.subVectors(l.at, l.before).sub(CARRIED);
        l.at.addScaledVector(TIP, nature.keep).addScaledVector(CARRIED, 1 - nature.air);
        l.at.addScaledVector(TIP.subVectors(TARGET, l.at), spring * STEP * STEP);
        l.at.y += GRAVITY * STEP * STEP;
        l.before.copy(KEPT);
        holdBack(l.at, ANCHOR, CUT_WAY, nature.swing + slump);
        const ahead = -TIP.subVectors(l.at, top).dot(BACK) - nature.ahead;
        if (ahead > 0) l.at.addScaledVector(BACK, ahead);
        if (kind !== 'tail') {
          KEPT.copy(l.at);
          this.layOverLegs(ANCHOR, l.at, nature.over);
          // A leg carries cloth, it does not throw it.
          holdBack(l.at, ANCHOR, CUT_WAY, nature.carried + slump);
          l.before.add(KEPT.subVectors(l.at, KEPT));
        }
        if (this.laid > 0) l.at.y = Math.max(l.at.y, this.origin.y + LAYER);
        l.at.sub(ANCHOR).setLength(length).add(ANCHOR);
      }
      FROM.subVectors(TARGET, ANCHOR).normalize();
      SWING.setFromUnitVectors(FROM, TIP.subVectors(l.at, ANCHOR).normalize());
      // bone local = parent⁻¹ · swing · parent · rest
      PARENT_TURN.copy(LINK_TURN).multiply(SCRATCH.copy(l.rest).invert());
      l.bone.quaternion.copy(PARENT_TURN).invert().multiply(SWING).multiply(LINK_TURN);
      WORLD.compose(ANCHOR, LINK_TURN.premultiply(SWING), SCALE);
    }
    links[0].bone.updateMatrixWorld(true);
  }

  /**
   * Cloth lies over a leg on the side it hangs from, however high the knee comes: in front of a standing leg, on top
   * of a lifted one. Each felt point is moved to that side of the leg and the joint below follows in proportion.
   */
  private layOverLegs(anchor: Vector3, joint: Vector3, over: number): void {
    for (const { from, to, radius: leg } of this.legs) {
      const radius = leg + over;
      FROM.setFromMatrixPosition(from.matrixWorld);
      AXIS.setFromMatrixPosition(to.matrixWorld).sub(FROM);
      const length = AXIS.length();
      AXIS.divideScalar(length);
      // A leg lifted towards this panel carries it on top; one lifted away leaves it hanging behind.
      SIDE.copy(OUT);
      SIDE.y += Math.min(1, Math.max(0, OUT.dot(AXIS) * 3));
      SIDE.addScaledVector(AXIS, -SIDE.dot(AXIS)).normalize();
      for (const share of FELT_AT) {
        TIP.lerpVectors(anchor, joint, share).sub(FROM);
        const along = TIP.dot(AXIS);
        if (along < 0 || along > length + radius) continue;
        const above = TIP.dot(SIDE);
        const beside2 = TIP.lengthSq() - along * along - above * above;
        const reach2 = (radius * SPAN) ** 2;
        if (beside2 > reach2) continue;
        const surface = radius * Math.sqrt(1 - beside2 / reach2);
        if (above < surface) joint.addScaledVector(SIDE, (surface - above) / Math.max(share, LEVER));
      }
    }
  }
}

/** Turns `joint` about `anchor` until it is no more than `most` rad from the direction `way`. */
function holdBack(joint: Vector3, anchor: Vector3, way: Vector3, most: number): void {
  TIP.subVectors(joint, anchor);
  const length = TIP.length();
  const along = TIP.dot(way);
  if (along >= length * Math.cos(most)) return;
  TIP.addScaledVector(way, -along).normalize();
  joint.copy(anchor).addScaledVector(way, length * Math.cos(most)).addScaledVector(TIP, length * Math.sin(most));
}

function link(bone: Object3D, next: Object3D): Link {
  return {
    bone, rest: bone.quaternion.clone(), offset: next.position.clone(), length: next.position.length(),
    at: new Vector3(), before: new Vector3(), from: new Vector3(),
  };
}
