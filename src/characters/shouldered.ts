// A sack on a man's right shoulder: bent and leaning under it, his head out of its way, the right hand flat against
// its outer side, a shorter step and knees that give at each one; and setting it down, with a dip of the knees and that
// shoulder, both hands to it. The porters' and Arman's are the same.
import { type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { findTorso, leanSpine, type Torso } from './bodyPose';
import { type Limb, solveTwoBone } from './ik';
import { Palm } from './palm';
import { droop, sackProp } from './sack';

export const LOAD = {
  /** He stands this much lower under it, m, and each footfall takes him down as a landing at this speed would, m/s. */
  sink: 0.05, thud: 1,
  /** His legs turn over this much faster than the ground goes by: shorter steps. */
  cadence: 1.2,
  /** The sack's middle from the shoulder joint: up, and out from the neck, m. */
  up: 0.18, out: 0.07,
  /** How far the trunk tips forward, and away from the sack, as shares of its length. */
  forward: 0.2, aside: 0.12,
  /** The head tips out of its way, and the chin comes up so that he sees where he goes under it, rad. */
  head: 0.3, chin: 0.3,
  /** Standing still he holds himself up: this share of the walking lean of trunk and neck. */
  upright: 0.5,
  /** He takes its weight, and is rid of it, over this long; it swings up from the ground in this long, s. */
  settle: 0.25, swing: 0.35,
  /** Setting it down takes this long, s; he goes this much lower, m, bows this much further and dips that shoulder. */
  lower: 0.4, dip: 0.24, bow: 0.16, sag: 0.2,
  /** By then it has begun to roll off him: this much further out, m, and tipped this far over, rad. */
  off: 0.08, tip: 0.5,
} as const;

/** How the sack lies on the shoulder: its front a little high, its outer side a little low, rad. */
const LIE = { pitch: -0.12, roll: 0.14 } as const;
/**
 * Where each wrist goes, in the sack's own frame before it droops: the palm on the cloth, the fingers up its side. As it
 * rolls off him the hands give it `CLEAR` more room, m, so that no arm is caught in it.
 */
const GRIPS = { right: new Vector3(-0.188, -0.08, 0.2), left: new Vector3(0.188, -0.07, 0.1) } as const;
const CLEAR = 0.045;

const FORWARD = new Vector3();
const LEFT = new Vector3();
const PELVIS = new Vector3();
const AIM = new Vector3();
const SHOULDER = new Vector3();
const PLACE = new Vector3();
const HAND = new Vector3();
const POLE = new Vector3();
const OUTWARD = new Vector3();
const TIP = new Quaternion();
const WORLD = new Quaternion();
const PARENT = new Quaternion();

const smooth = (k: number): number => k * k * (3 - 2 * k);
/** Faster than this he is walking, m/s. */
const WALKING = 0.25;

/** An arm that holds the sack: the limb, its hand laid flat, and where on him it last held, to let go from. */
interface Holder { readonly limb: Limb; readonly palm: Palm | null; readonly side: 1 | -1; readonly held: Vector3; on: number }

export class Shouldered {
  carrying = false;
  private readonly sack: Mesh = sackProp();
  private readonly torso: Torso | null;
  private readonly right: Holder | null;
  private readonly left: Holder | null;
  /** How much of its weight is on him, 0..1, how far it has swung up to the shoulder, and how far down again. */
  private weight = 0;
  private swung = 1;
  private lowered = 0;
  private lowering = false;
  /** How far he is bent into his walk, 0 standing to 1. */
  private stride = 0;
  private readonly from = new Vector3();

  constructor(private readonly root: Object3D) {
    this.torso = findTorso(root);
    this.right = holder(root, 'r');
    this.left = holder(root, 'l');
    this.sack.visible = false;
    root.add(this.sack);
  }

  /** How much lower it has him stand, m, and how much faster it turns his legs over. */
  get sink(): number { return LOAD.sink * this.weight + LOAD.dip * smooth(this.lowered); }
  get cadence(): number { return 1 + (LOAD.cadence - 1) * this.weight; }

  /** Takes it up (swung from `from` on the ground, when given) or is rid of it. */
  set(carrying: boolean, from?: Vector3): void {
    if (carrying === this.carrying) return;
    this.carrying = carrying;
    this.lowering = false;
    this.sack.visible = carrying;
    this.swung = carrying && from ? 0 : 1;
    if (from) this.from.copy(from);
  }

  /** Bends to set it down at his right side. It stays on his shoulder until he is rid of it. */
  lower(): void {
    this.lowering = this.carrying;
  }

  /** Where the sack is in the world, into `out`; false when he has none. */
  at(out: Vector3): boolean {
    if (this.carrying) this.sack.getWorldPosition(out);
    return this.carrying;
  }

  /** Bends the posed skeleton under the sack, puts it on the shoulder and his hands on it; `speed` he goes at, m/s. */
  apply(dt: number, speed: number): void {
    const step = dt / LOAD.settle;
    this.stride = speed > WALKING ? Math.min(1, this.stride + step) : Math.max(0, this.stride - step);
    this.weight = this.carrying ? Math.min(1, this.weight + step) : Math.max(0, this.weight - step);
    this.lowered = this.lowering ? Math.min(1, this.lowered + dt / LOAD.lower) : Math.max(0, this.lowered - step);
    if (this.weight <= 0 || !this.torso || !this.right || !this.left) return;
    const forward = FORWARD.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    const left = LEFT.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    this.stoop(forward, left);
    this.tipHead(forward, left);
    if (this.carrying) {
      this.swung = Math.min(1, this.swung + dt / LOAD.swing);
      this.place(left);
    }
    this.grip(this.right, GRIPS.right, this.weight * this.swung, forward);
    this.grip(this.left, GRIPS.left, smooth(this.lowered), forward);
  }

  /** The share of the walking lean he has now. */
  private get bent(): number { return LOAD.upright + (1 - LOAD.upright) * this.stride; }

  private stoop(forward: Vector3, left: Vector3): void {
    const { pelvis, neck } = this.torso!;
    pelvis.getWorldPosition(PELVIS);
    neck.getWorldPosition(AIM);
    const length = AIM.distanceTo(PELVIS);
    const down = smooth(this.lowered);
    const bent = this.bent;
    // Under it he leans away from it; setting it down he leans after it.
    AIM.addScaledVector(forward, length * (LOAD.forward * bent + LOAD.bow * down)).addScaledVector(left, length * (LOAD.aside * bent * (1 - down) - LOAD.sag * down));
    leanSpine(this.torso!, AIM, this.weight);
  }

  private tipHead(forward: Vector3, left: Vector3): void {
    const { neck } = this.torso!;
    TIP.setFromAxisAngle(forward, -LOAD.head * this.bent * this.weight).premultiply(WORLD.setFromAxisAngle(left, -LOAD.chin * this.weight));
    neck.getWorldQuaternion(WORLD).premultiply(TIP);
    neck.parent!.getWorldQuaternion(PARENT).invert();
    neck.quaternion.copy(PARENT.multiply(WORLD));
    neck.updateMatrixWorld(true);
  }

  private place(left: Vector3): void {
    const down = smooth(this.lowered);
    this.right!.limb.root.getWorldPosition(PLACE).addScaledVector(left, -(LOAD.out + LOAD.off * down)).y += LOAD.up;
    if (this.swung < 1) PLACE.lerpVectors(this.from, AIM.copy(PLACE), smooth(this.swung));
    this.root.worldToLocal(this.sack.position.copy(PLACE));
    this.sack.rotation.set(LIE.pitch, 0, LIE.roll + LOAD.tip * down);
    this.sack.updateMatrixWorld(true);
  }

  /** A hand flat against its side, `share` of the way there; rid of it, the arm comes off from where it held. */
  private grip(holder: Holder, at: Vector3, share: number, forward: Vector3): void {
    if (this.carrying) holder.on = share;
    else holder.on = Math.min(holder.on, this.weight);
    if (holder.on <= 0) return;
    const { limb, palm, side, held } = holder;
    if (this.carrying) {
      held.set(at.x + Math.sign(at.x) * CLEAR * smooth(this.lowered), at.y - droop(at.z), at.z);
      this.root.worldToLocal(this.sack.localToWorld(held));
    }
    limb.root.getWorldPosition(SHOULDER);
    limb.end.getWorldPosition(HAND).lerp(this.root.localToWorld(PLACE.copy(held)), holder.on);
    // The elbow out ahead of him and low, under the sack and clear of it.
    POLE.copy(SHOULDER).addScaledVector(forward, 0.35).addScaledVector(LEFT, 0.35 * side).y -= 0.2;
    solveTwoBone(limb, HAND, POLE);
    if (!palm) return;
    OUTWARD.set(side, 0, 0).applyQuaternion(this.sack.getWorldQuaternion(WORLD));
    palm.lay(OUTWARD.setY(0).normalize(), forward, holder.on);
  }
}

function holder(root: Object3D, side: 'l' | 'r'): Holder | null {
  const [upper, lower, hand] = ['upperarm', 'lowerarm', 'hand'].map((name) => root.getObjectByName(`${name}_${side}`));
  if (!upper || !lower || !hand) return null;
  return { limb: { root: upper, mid: lower, end: hand }, palm: Palm.of(hand), side: side === 'l' ? 1 : -1, held: new Vector3(), on: 0 };
}
