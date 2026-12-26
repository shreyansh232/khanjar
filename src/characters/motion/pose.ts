// A pose as plain numbers: one local rotation per animated bone plus where the pelvis sits. Clips are sampled into
// poses, poses are blended, and only the finished one is written to the skeleton, so nothing ever builds up on it.
import { type Object3D, Quaternion, Vector3 } from 'three';
import type { Build } from '../build';

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const SIDES = ['l', 'r'];

/** Every animated bone, parents before children. */
export const BONES: readonly string[] = [
  'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head',
  ...SIDES.flatMap((s) => [
    ...['clavicle', 'upperarm', 'lowerarm', 'hand'].map((b) => `${b}_${s}`),
    ...FINGERS.flatMap((f) => [1, 2, 3].map((n) => `${f}_0${n}_${s}`)),
  ]),
  ...SIDES.flatMap((s) => ['thigh', 'calf', 'foot', 'ball'].map((b) => `${b}_${s}`)),
];
export const BONE_COUNT = BONES.length;

export function boneIndex(name: string): number {
  const i = BONES.indexOf(name);
  if (i < 0) throw new Error(`unknown bone ${name}`);
  return i;
}

export class Pose {
  /** Four numbers per bone, in the order of BONES. */
  readonly rotations = new Float32Array(BONE_COUNT * 4);
  /** The pelvis's place in its parent's frame, for the skeleton the clips were made on. */
  readonly pelvis = new Float32Array(3);

  constructor() {
    for (let i = 3; i < this.rotations.length; i += 4) this.rotations[i] = 1;
  }

  copy(other: Pose): this {
    this.rotations.set(other.rotations);
    this.pelvis.set(other.pelvis);
    return this;
  }

  /** Moves this pose toward `other` by `weight`, per bone scaled by `mask` when given (the pelvis follows its bone's). */
  blend(other: Pose, weight: number, mask?: Float32Array): this {
    for (let b = 0; b < BONE_COUNT; b++) {
      const k = mask ? weight * mask[b] : weight;
      if (k > 0) nlerp(this.rotations, b * 4, other.rotations, b * 4, k);
    }
    const k = mask ? weight * mask[0] : weight;
    for (let i = 0; i < 3; i++) this.pelvis[i] += (other.pelvis[i] - this.pelvis[i]) * k;
    return this;
  }
}

const AXIS = new Vector3();
const OWN = new Quaternion();
const DELTA = new Quaternion();
const ABOVE = new Quaternion();

/**
 * Turns one bone by the scaled axis `turn`, given in the frame `parent` is given in: the frame above the bone, which
 * moves on to the bone's own, so that a chain is turned by calling this down its length.
 */
export function turnBone(pose: Pose, bone: number, turn: Vector3, parent: Quaternion): void {
  const at = bone * 4;
  OWN.fromArray(pose.rotations, at);
  const angle = turn.length();
  if (angle > 1e-5) {
    DELTA.setFromAxisAngle(AXIS.copy(turn).divideScalar(angle), angle);
    OWN.premultiply(parent).premultiply(DELTA).premultiply(ABOVE.copy(parent).invert());
    OWN.toArray(pose.rotations, at);
  }
  parent.multiply(OWN);
}

/** `a[i..]` turns toward `b[j..]` by `k`, the short way, and stays a unit quaternion. */
export function nlerp(a: Float32Array, i: number, b: Float32Array, j: number, k: number): void {
  const dot = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3];
  const to = dot < 0 ? -k : k;
  const from = 1 - k;
  const x = a[i] * from + b[j] * to;
  const y = a[i + 1] * from + b[j + 1] * to;
  const z = a[i + 2] * from + b[j + 2] * to;
  const w = a[i + 3] * from + b[j + 3] * to;
  const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  a[i] = x * n;
  a[i + 1] = y * n;
  a[i + 2] = z * n;
  a[i + 3] = w * n;
}

/** A skeleton's bones in the order of BONES (missing ones are null), and how its size compares with the clips' rig. */
export class Skeleton {
  private readonly bones: ReadonlyArray<Object3D | null>;

  constructor(root: Object3D, private readonly build: Pick<Build, 'legRatio' | 'raise'>) {
    this.bones = BONES.map((name) => root.getObjectByName(name) ?? null);
  }

  apply(pose: Pose): void {
    this.bones.forEach((bone, b) => bone?.quaternion.fromArray(pose.rotations, b * 4));
    if (this.bones[0]) this.hipsOf(pose, this.bones[0].position);
  }

  /** Where `pose` puts this skeleton's pelvis, in its parent's frame (Z up, as the clips were made). */
  hipsOf(pose: Pose, out: Vector3): Vector3 {
    out.fromArray(pose.pelvis).multiplyScalar(this.build.legRatio);
    out.z += this.build.raise;
    return out;
  }
}

/** Weights per bone for laying one pose over part of another: how much of each bone listed (and all below it) is taken. */
export function maskOf(weights: Readonly<Record<string, number>>): Float32Array {
  const mask = new Float32Array(BONE_COUNT);
  BONES.forEach((name, b) => { mask[b] = weights[name] ?? inherited(name, weights); });
  return mask;
}

/** Hands and fingers go with their arm; everything else not listed takes nothing. */
function inherited(name: string, weights: Readonly<Record<string, number>>): number {
  const side = name.slice(-2);
  const arm = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(name);
  return arm ? weights[`arm${side}`] ?? weights.arms ?? 0 : 0;
}
