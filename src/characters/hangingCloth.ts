// Cloth that hangs and swings: skirts, sash ends, turban tails. The tailor's models carry chains of bones for them
// (`skirt3_0`, `skirt3_1`...); each joint below the first is a small weight on a string that falls, lags behind the
// body, springs back towards how it was cut, and is pushed aside by the legs.
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';

const CHAIN = /^(skirt|sash|tail)(\d*)_(\d)$/;
const GRAVITY = -9.8;
const STEP = 1 / 90;
const MAX_STEPS = 4;
/** Farther than this (m) in one frame is a teleport: the cloth starts again from rest. */
const JUMP = 1.5;
/**
 * Pull back to the cut shape (1/s²), share of speed kept per step, and how far starting, stopping and turning may swing
 * it from that shape (rad; a lifted leg may carry it further), by kind of cloth.
 */
const NATURE = {
  skirt: { spring: 95, keep: 0.955, swing: 0.6 },
  sash: { spring: 26, keep: 0.972, swing: 0.9 },
  tail: { spring: 34, keep: 0.965, swing: 1 },
} as const;
/** Legs in their cloth, metres, and how far down each skirt panel they are felt. */
const THIGH = 0.105;
const SHIN = 0.085;
/** Panels this much wider than the leg still feel it: cloth stretches across from one to the next. */
const SPAN = 1.6;
const FELT_AT = [0.35, 0.7, 1] as const;

interface Link {
  readonly bone: Object3D;
  /** Rest rotation, and the next joint's rest offset, in this bone's own frame. */
  readonly rest: Quaternion;
  readonly offset: Vector3;
  readonly length: number;
  readonly at: Vector3;
  readonly before: Vector3;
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
const LOCAL = new Matrix4();
const WORLD = new Matrix4();

export class HangingCloth {
  private readonly chains: Chain[] = [];
  private readonly legs: { from: Object3D; to: Object3D; radius: number }[] = [];
  private readonly origin = new Vector3(Infinity, 0, 0);
  private readonly root: Object3D;
  private owed = 0;

  constructor(root: Object3D) {
    this.root = root;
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
    const fresh = ANCHOR.distanceTo(this.origin) > JUMP;
    this.origin.copy(ANCHOR);
    this.owed = fresh ? 0 : Math.min(this.owed + dt, STEP * MAX_STEPS);
    const steps = Math.floor(this.owed / STEP);
    this.owed -= steps * STEP;
    for (const chain of this.chains) this.swing(chain, steps, fresh);
  }

  private swing({ kind, links, outward }: Chain, steps: number, fresh: boolean): void {
    const { spring, keep, swing } = NATURE[kind];
    const parent = links[0].bone.parent!;
    WORLD.copy(parent.matrixWorld);
    OUT.copy(outward).transformDirection(WORLD);
    for (const l of links) {
      // Where the cut of the cloth would put this joint and the next, given the joint above.
      WORLD.multiply(LOCAL.compose(l.bone.position, l.rest, l.bone.scale));
      WORLD.decompose(ANCHOR, LINK_TURN, SCALE);
      TARGET.copy(l.offset).applyMatrix4(WORLD);
      const length = l.length * SCALE.y;
      if (fresh) { l.at.copy(TARGET); l.before.copy(TARGET); }
      for (let i = 0; i < steps; i++) {
        KEPT.copy(l.at);
        l.at.addScaledVector(TIP.subVectors(l.at, l.before), keep);
        l.at.addScaledVector(TIP.subVectors(TARGET, l.at), Math.min(1, spring * STEP * STEP));
        l.at.y += GRAVITY * STEP * STEP;
        l.before.copy(KEPT);
        holdBack(l.at, ANCHOR, TARGET, swing);
        if (kind !== 'tail') this.layOverLegs(ANCHOR, l.at);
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
  private layOverLegs(anchor: Vector3, joint: Vector3): void {
    for (const { from, to, radius } of this.legs) {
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
        if (above < surface) joint.addScaledVector(SIDE, (surface - above) / share);
      }
    }
  }
}

/** Turns `joint` about `anchor` until it is no more than `most` rad from the way to `cut`. */
function holdBack(joint: Vector3, anchor: Vector3, cut: Vector3, most: number): void {
  FROM.subVectors(cut, anchor).normalize();
  TIP.subVectors(joint, anchor);
  const length = TIP.length();
  const along = TIP.dot(FROM);
  if (along >= length * Math.cos(most)) return;
  TIP.addScaledVector(FROM, -along).normalize();
  joint.copy(anchor).addScaledVector(FROM, length * Math.cos(most)).addScaledVector(TIP, length * Math.sin(most));
}

function link(bone: Object3D, next: Object3D): Link {
  return {
    bone, rest: bone.quaternion.clone(), offset: next.position.clone(), length: next.position.length(),
    at: new Vector3(), before: new Vector3(),
  };
}
