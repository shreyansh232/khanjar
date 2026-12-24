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

/** Standing, cloth falls the way it was cut. Once the trunk's rise (1 upright, 0 flat, less with the head below the hips) drops through this, it sinks to the ground. */
const LAID = [0.55, 0.25] as const;
/** What is left of the pull to the cut shape on a body that lies, how much farther the cloth may fall, rad, how thick it lies, m, and what it keeps of its motion per step. */
const LIMP = 0.06;
const SLUMP = 1;
const LAYER = 0.015;
const HEAVY = 0.86;
/** Panels of a skirt are one cloth: how many times as far apart as they were cut they may come, standing (where legs part them) and lying. */
const APART = [3, 1.35] as const;
/** Hips or neck that move farther than this against his feet in one frame, m and m/s, were put there, not thrown: the cloth starts again from rest. */
const PUT = { least: 0.25, speed: 6 };
/** Steps in which cloth that starts again on a man who lies falls to the ground, before anyone sees it. */
const SETTLE = 120;

/** On a man who lies still (hips and neck move less than `stir` m a frame) the cloth calms down between these seconds and is then left alone. */
const REST = { from: 0.6, until: 1.6, stir: 0.001 };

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
  /** This frame: where it hangs from and how that is turned, where the cut would put the next joint and which way that is, how far away. */
  readonly anchor: Vector3;
  readonly turn: Quaternion;
  readonly target: Vector3;
  readonly cutWay: Vector3;
  reach: number;
}

interface Chain {
  readonly kind: keyof typeof NATURE;
  readonly links: Link[];
  /** Which way is out from the body here, in the parent bone's frame. */
  readonly outward: Vector3;
  /** This frame: the joint reached so far, as it hangs and as it was cut; and out from the body here. */
  readonly world: Matrix4;
  readonly cut: Matrix4;
  readonly out: Vector3;
}

/** Two panels side by side, and how far apart the cut has them at each joint. */
interface Seam {
  readonly a: Chain;
  readonly b: Chain;
  readonly apart: readonly number[];
}

const KEPT = new Vector3();
const START = new Vector3();
const FEET = new Vector3();
const TIP = new Vector3();
const AXIS = new Vector3();
const FROM = new Vector3();
const PARENT_TURN = new Quaternion();
const SWING = new Quaternion();
const SCRATCH = new Quaternion();
const SCALE = new Vector3();
const SIDE = new Vector3();
const CARRIED = new Vector3();
const BACK = new Vector3();
const LOCAL = new Matrix4();

export class HangingCloth {
  private readonly chains: Chain[] = [];
  private readonly seams: Seam[] = [];
  private readonly legs: { from: Object3D; to: Object3D; radius: number }[] = [];
  private readonly origin = new Vector3(Infinity, 0, 0);
  private readonly root: Object3D;
  private readonly trunk: readonly Object3D[];
  /** His hips and neck as seen from where he stands, at the last frame. */
  private readonly was = [new Vector3(), new Vector3()];
  /** 0 on his feet, 1 on the ground. */
  private laid = 0;
  /** Seconds since he last stirred. */
  private still = 0;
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
      this.chains.push({
        kind, links: bones.slice(0, -1).map((bone, i) => link(bone, bones[i + 1])), outward, world: new Matrix4(), cut: new Matrix4(), out: new Vector3(),
      });
    }
    this.seams = seamsOf(this.chains.filter(({ kind }) => kind === 'skirt'));
    for (const side of ['l', 'r']) {
      const [thigh, calf, foot] = ['thigh', 'calf', 'foot'].map((b) => root.getObjectByName(`${b}_${side}`));
      if (thigh && calf && foot) this.legs.push({ from: thigh, to: calf, radius: THIGH }, { from: calf, to: foot, radius: SHIN });
    }
  }

  /** Call once a frame after the body has been posed and its world matrices are up to date. */
  update(dt: number): void {
    if (this.chains.length === 0) return;
    FEET.setFromMatrixPosition(this.root.matrixWorld);
    const walked = FEET.distanceTo(this.origin);
    this.origin.copy(FEET);
    const moved = this.followTrunk();
    this.still = this.laid < 1 || walked + moved > REST.stir ? 0 : this.still + dt;
    if (this.still > REST.until) return;
    const fresh = walked > JUMP || moved > PUT.least + PUT.speed * dt;
    this.owed = fresh ? 0 : Math.min(this.owed + dt, STEP * MAX_STEPS);
    let steps = Math.floor(this.owed / STEP);
    this.owed -= steps * STEP;
    if (fresh && this.laid > 0) steps = SETTLE;
    for (const { links, world, cut, out, outward } of this.chains) {
      world.copy(links[0].bone.parent!.matrixWorld);
      cut.copy(world);
      out.copy(outward).transformDirection(world);
    }
    const depth = Math.max(...this.chains.map(({ links }) => links.length));
    // From the belt down: a joint hangs from where the one above has come to rest.
    for (let k = 0; k < depth; k++) {
      for (const chain of this.chains) if (chain.links[k]) this.swing(chain, chain.links[k], steps, fresh, dt);
      if (this.laid > 0) for (const seam of this.seams) this.holdTogether(seam, k);
      for (const { links, world } of this.chains) if (links[k]) turnTo(links[k], world);
    }
    for (const { links } of this.chains) links[0].bone.updateMatrixWorld(true);
  }

  /** Notes how flat he lies; how far his hips or neck have moved against his feet, m. */
  private followTrunk(): number {
    if (this.trunk.length < 2) return 0;
    let moved = 0;
    this.trunk.forEach((bone, i) => {
      const at = TIP.setFromMatrixPosition(bone.matrixWorld).sub(this.origin);
      moved = Math.max(moved, at.distanceTo(this.was[i]));
      this.was[i].copy(at);
    });
    const [hips, neck] = this.was;
    this.laid = 1 - MathUtils.smoothstep(TIP.subVectors(neck, hips).normalize().y, LAID[1], LAID[0]);
    return moved;
  }

  private swing(chain: Chain, l: Link, steps: number, fresh: boolean, dt: number): void {
    const { kind, links, world, cut, out } = chain;
    const nature = NATURE[kind];
    const spring = nature.spring * MathUtils.lerp(1, LIMP, this.laid);
    const keep = MathUtils.lerp(nature.keep, HEAVY, this.laid);
    const slump = SLUMP * this.laid;
    const give = 1 - MathUtils.smoothstep(this.still, REST.from, REST.until);
    const { anchor, turn, target, cutWay } = l;
    // Where the cut of the cloth would put this joint and the next, given the joint above.
    world.multiply(LOCAL.compose(l.bone.position, l.rest, l.bone.scale));
    cut.multiply(LOCAL);
    cutWay.copy(l.offset).transformDirection(cut);
    world.decompose(anchor, turn, SCALE);
    target.copy(l.offset).applyMatrix4(world);
    l.reach = l.length * SCALE.y;
    if (fresh) { l.at.copy(target); l.before.copy(target); l.from.copy(anchor); }
    CARRIED.subVectors(anchor, l.from).multiplyScalar(STEP / Math.max(dt, STEP / 2));
    l.from.copy(anchor);
    const top = links[0].anchor;
    BACK.copy(out).setY(0).normalize();
    for (let i = 0; i < steps; i++) {
      KEPT.copy(l.at);
      START.copy(l.at);
      TIP.subVectors(l.at, l.before).sub(CARRIED);
      l.at.addScaledVector(TIP, keep).addScaledVector(CARRIED, 1 - nature.air);
      l.at.addScaledVector(TIP.subVectors(target, l.at), spring * STEP * STEP);
      l.at.y += GRAVITY * STEP * STEP;
      l.before.copy(KEPT);
      holdBack(l.at, anchor, cutWay, nature.swing + slump);
      const ahead = -TIP.subVectors(l.at, top).dot(BACK) - nature.ahead;
      if (ahead > 0) l.at.addScaledVector(BACK, ahead);
      if (kind !== 'tail') {
        KEPT.copy(l.at);
        this.layOverLegs(anchor, l.at, out, nature.over);
        // A leg carries cloth, it does not throw it.
        holdBack(l.at, anchor, cutWay, nature.carried + slump);
        l.before.add(KEPT.subVectors(l.at, KEPT));
      }
      if (this.laid > 0) this.layOnGround(l);
      l.at.lerp(START, 1 - give).sub(anchor).setLength(l.reach).add(anchor);
    }
  }

  /** The ground pushes cloth out along him, not to wherever it happens to lean: that way lies his chest as well as his feet. */
  private layOnGround({ at, before, cutWay }: Link): void {
    const under = this.origin.y + LAYER - at.y;
    if (under <= 0) return;
    TIP.copy(cutWay).setY(0).multiplyScalar(under);
    at.add(TIP);
    before.add(TIP);
    at.y += under;
    before.y = at.y;
  }

  /** Draws two panels together that have come too far apart, or the cloth between them would be torn wide open. */
  private holdTogether({ a, b, apart }: Seam, k: number): void {
    const [l, r] = [a.links[k], b.links[k]];
    if (!l || !r) return;
    const most = apart[k] * MathUtils.lerp(APART[0], APART[1], this.laid);
    const between = TIP.subVectors(r.at, l.at).length();
    if (between <= most) return;
    TIP.multiplyScalar((between - most) / between / 2);
    // Only the place, not the speed: cloth that is held does not fly off.
    for (const [joint, way] of [[l, 1], [r, -1]] as const) {
      KEPT.copy(joint.at);
      joint.at.addScaledVector(TIP, way).sub(joint.anchor).setLength(joint.reach).add(joint.anchor);
      joint.before.add(joint.at).sub(KEPT);
    }
  }

  /**
   * Cloth lies over a leg on the side it hangs from, however high the knee comes: in front of a standing leg, on top
   * of a lifted one. Each felt point is moved to that side of the leg and the joint below follows in proportion.
   */
  private layOverLegs(anchor: Vector3, joint: Vector3, out: Vector3, over: number): void {
    for (const { from, to, radius: leg } of this.legs) {
      const radius = leg + over;
      FROM.setFromMatrixPosition(from.matrixWorld);
      AXIS.setFromMatrixPosition(to.matrixWorld).sub(FROM);
      const length = AXIS.length();
      AXIS.divideScalar(length);
      // A leg lifted towards this panel carries it on top; one lifted away leaves it hanging behind.
      SIDE.copy(out);
      SIDE.y += Math.min(1, Math.max(0, out.dot(AXIS) * 3));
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

/** Turns a joint's bone so that the next one comes to where the cloth has swung, and `world` with it. */
function turnTo({ bone, rest, anchor, turn, target, at }: Link, world: Matrix4): void {
  FROM.subVectors(target, anchor).normalize();
  SWING.setFromUnitVectors(FROM, TIP.subVectors(at, anchor).normalize());
  // bone local = parent⁻¹ · swing · parent · rest
  PARENT_TURN.copy(turn).multiply(SCRATCH.copy(rest).invert());
  bone.quaternion.copy(PARENT_TURN).invert().multiply(SWING).multiply(turn);
  world.compose(anchor, turn.premultiply(SWING), SCALE.setFromMatrixScale(world));
}

/** The panels of a skirt in the order they were cut, each with the next one round. */
function seamsOf(panels: Chain[]): Seam[] {
  if (panels.length < 3) return [];
  const joints = panels.map(({ links }) => links.map(({ bone, offset }) => offset.clone().applyMatrix4(bone.matrixWorld)));
  return panels.map((a, i) => {
    const j = (i + 1) % panels.length;
    return { a, b: panels[j], apart: joints[i].map((at, k) => at.distanceTo(joints[j][k] ?? at)) };
  });
}

function link(bone: Object3D, next: Object3D): Link {
  return {
    bone, rest: bone.quaternion.clone(), offset: next.position.clone(), length: next.position.length(),
    at: new Vector3(), before: new Vector3(), from: new Vector3(),
    anchor: new Vector3(), turn: new Quaternion(), target: new Vector3(), cutWay: new Vector3(), reach: 0,
  };
}
