// A sack on a man's right shoulder: bent and leaning under it, his head out of its way, one hand up to steady it, a
// shorter step and knees that give at each one. The porters' and Arman's are the same.
import { type BufferGeometry, ConeGeometry, Group, type Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { findTorso, leanSpine, type Torso } from './bodyPose';
import { type Limb, solveTwoBone } from './ik';
import { fuse, material, part, shared } from './props';

export const LOAD = {
  /** He stands this much lower under it, m, and each footfall takes him down as a landing at this speed would, m/s. */
  sink: 0.05, thud: 1,
  /** His legs turn over this much faster than the ground goes by: shorter steps. */
  cadence: 1.2,
  /** The sack's middle from the shoulder joint: up, and out from the neck, m. */
  up: 0.17, out: 0.05,
  /** How far the trunk tips forward, and away from the sack, as shares of its length. */
  forward: 0.2, aside: 0.12,
  /** The head tips out of its way, rad. */
  head: 0.3,
  /** He takes its weight, and is rid of it, over this long; it swings up from the ground in this long, s. */
  settle: 0.25, swing: 0.35,
} as const;

/** From the middle of a sack lying on its side down to the ground, m. */
export const SACK_REST = 0.13;
const SIZE = { wide: 0.34, high: 0.28, long: 0.62 } as const;
const JUTE = 0x9d7f57;
const TWINE = 0x6e5436;
/** How the sack lies on the shoulder: its front a little high, its outer side a little low, rad. */
const LIE = { pitch: -0.12, roll: 0.14 } as const;
/** Where the wrist goes to hold it, in the sack's own frame: its outer side, toward the front; the fingers reach over. */
const GRIP = new Vector3(-0.13, -0.01, 0.2);

const FORWARD = new Vector3();
const LEFT = new Vector3();
const PELVIS = new Vector3();
const AIM = new Vector3();
const SHOULDER = new Vector3();
const PLACE = new Vector3();
const HAND = new Vector3();
const POLE = new Vector3();
const TIP = new Quaternion();
const WORLD = new Quaternion();
const PARENT = new Quaternion();

/** A filled sack, its long side along Z, about its own middle. */
export function sackProp(): Group {
  const sack = new Group();
  const cloth = material(JUTE, 0, 0.95);
  const body = part(shared('sack', filled), cloth);
  body.scale.set(SIZE.wide, SIZE.high, SIZE.long);
  const neck = part(shared('sack-neck', () => new ConeGeometry(0.065, 0.08, 7).rotateX(Math.PI / 2)), cloth);
  neck.position.z = -SIZE.long / 2 - 0.02;
  const tie = part(shared('sack-tie', () => new TorusGeometry(0.04, 0.014, 6, 12)), material(TWINE, 0, 0.95));
  tie.position.z = -SIZE.long / 2 - 0.01;
  sack.add(body, neck, tie);
  return fuse(sack);
}

/** A ball pushed out toward a box and creased: grain in jute. */
function filled(): BufferGeometry {
  const geometry = new SphereGeometry(0.5, 16, 12);
  const at = geometry.getAttribute('position');
  const v = new Vector3();
  const squared = (c: number): number => Math.sign(c) * Math.abs(c) ** 0.7;
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).multiplyScalar(2);
    v.set(squared(v.x), squared(v.y), squared(v.z));
    v.multiplyScalar(0.5 * (1 + 0.05 * Math.sin(v.x * 7 + v.z * 5) * Math.sin(v.y * 6 + 1)));
    at.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export class Shouldered {
  carrying = false;
  private readonly sack = sackProp();
  private readonly torso: Torso | null;
  private readonly neck: Object3D | undefined;
  private readonly arm: Limb | null;
  /** How much of its weight is on him, 0..1, and how far it has swung up to the shoulder. */
  private weight = 0;
  private swung = 1;
  private readonly from = new Vector3();

  constructor(private readonly root: Object3D) {
    this.torso = findTorso(root);
    this.neck = this.torso?.neck;
    const [upper, lower, hand] = ['upperarm_r', 'lowerarm_r', 'hand_r'].map((name) => root.getObjectByName(name));
    this.arm = upper && lower && hand ? { root: upper, mid: lower, end: hand } : null;
    this.sack.visible = false;
    root.add(this.sack);
  }

  /** How much lower it has him stand, m, and how much faster it turns his legs over. */
  get sink(): number { return LOAD.sink * this.weight; }
  get cadence(): number { return 1 + (LOAD.cadence - 1) * this.weight; }

  /** Takes it up (swung from `from` on the ground, when given) or is rid of it. */
  set(carrying: boolean, from?: Vector3): void {
    if (carrying === this.carrying) return;
    this.carrying = carrying;
    this.sack.visible = carrying;
    this.swung = carrying && from ? 0 : 1;
    if (from) this.from.copy(from);
  }

  /** Bends the posed skeleton under the sack and puts it on the shoulder. */
  apply(dt: number): void {
    const step = dt / LOAD.settle;
    this.weight = this.carrying ? Math.min(1, this.weight + step) : Math.max(0, this.weight - step);
    if (this.weight <= 0 || !this.torso || !this.arm) return;
    const forward = FORWARD.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    const left = LEFT.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    this.stoop(forward, left);
    this.tipHead(forward);
    if (!this.carrying) return;
    this.swung = Math.min(1, this.swung + dt / LOAD.swing);
    this.place(left);
    this.steady(forward, left);
  }

  private stoop(forward: Vector3, left: Vector3): void {
    const { pelvis, neck } = this.torso!;
    pelvis.getWorldPosition(PELVIS);
    neck.getWorldPosition(AIM);
    const length = AIM.distanceTo(PELVIS);
    AIM.addScaledVector(forward, length * LOAD.forward).addScaledVector(left, length * LOAD.aside);
    leanSpine(this.torso!, AIM, this.weight);
  }

  private tipHead(forward: Vector3): void {
    const neck = this.neck!;
    TIP.setFromAxisAngle(forward, -LOAD.head * this.weight);
    neck.getWorldQuaternion(WORLD).premultiply(TIP);
    neck.parent!.getWorldQuaternion(PARENT).invert();
    neck.quaternion.copy(PARENT.multiply(WORLD));
    neck.updateMatrixWorld(true);
  }

  private place(left: Vector3): void {
    this.arm!.root.getWorldPosition(PLACE).addScaledVector(left, -LOAD.out).y += LOAD.up;
    const k = this.swung * this.swung * (3 - 2 * this.swung);
    if (k < 1) PLACE.lerpVectors(this.from, AIM.copy(PLACE), k);
    this.root.worldToLocal(this.sack.position.copy(PLACE));
    this.sack.rotation.set(LIE.pitch, 0, LIE.roll);
    this.sack.updateMatrixWorld(true);
  }

  /** The right hand up on it, the elbow out ahead of him. */
  private steady(forward: Vector3, left: Vector3): void {
    const arm = this.arm!;
    arm.root.getWorldPosition(SHOULDER);
    arm.end.getWorldPosition(HAND).lerp(this.sack.localToWorld(PLACE.copy(GRIP)), this.weight * this.swung);
    POLE.copy(SHOULDER).addScaledVector(forward, 0.35).addScaledVector(left, -0.4).y -= 0.1;
    solveTwoBone(arm, HAND, POLE);
  }
}
