// Procedural torso pose for climbing: moves the pelvis to a world point and leans the spine toward another,
// so a climber hangs close to the wall with bent hips instead of standing upright in front of it.
import { Object3D, Quaternion, Vector3 } from 'three';

export interface Torso {
  readonly pelvis: Object3D;
  readonly spine: readonly Object3D[];
  readonly neck: Object3D;
}

const SPINE = ['spine_01', 'spine_02', 'spine_03'];

export function findTorso(root: Object3D): Torso | null {
  const pelvis = root.getObjectByName('pelvis');
  const neck = root.getObjectByName('neck_01');
  const spine = SPINE.map((n) => root.getObjectByName(n));
  if (!pelvis || !neck || spine.some((b) => !b)) return null;
  return { pelvis, neck, spine: spine as Object3D[] };
}

const a = new Vector3();
const b = new Vector3();
const delta = new Quaternion();
const part = new Quaternion();
const world = new Quaternion();
const parentWorld = new Quaternion();
const IDENTITY = new Quaternion();

/** Moves the pelvis toward world point `target` by `weight` (0 = animated, 1 = on the target). */
export function placePelvis(torso: Torso, target: Vector3, weight: number): void {
  torso.pelvis.updateMatrixWorld(true);
  torso.pelvis.getWorldPosition(a);
  b.copy(a).lerp(target, weight);
  torso.pelvis.parent!.worldToLocal(b);
  torso.pelvis.position.copy(b);
  torso.pelvis.updateMatrixWorld(true);
}

/** Bends the spine so pelvis→neck points toward `aim` (a world point), shared evenly across the spine bones. */
export function leanSpine(torso: Torso, aim: Vector3, weight: number): void {
  torso.pelvis.getWorldPosition(a);
  torso.neck.getWorldPosition(b);
  b.sub(a);
  const wanted = aim.clone().sub(a);
  if (b.lengthSq() < 1e-8 || wanted.lengthSq() < 1e-8) return;
  delta.setFromUnitVectors(b.normalize(), wanted.normalize());
  part.copy(IDENTITY).slerp(delta, weight / torso.spine.length);
  for (const bone of torso.spine) {
    bone.updateMatrixWorld(true);
    bone.getWorldQuaternion(world).premultiply(part);
    bone.parent!.getWorldQuaternion(parentWorld).invert();
    bone.quaternion.copy(parentWorld.multiply(world));
    bone.updateMatrixWorld(true);
  }
}
