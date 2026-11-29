// Analytic two-bone IK (shoulder–elbow–hand, hip–knee–foot), applied on top of the
// animated pose so hands land exactly on ledges and feet press against the wall.
import { Object3D, Quaternion, Vector3 } from 'three';

export interface Limb {
  readonly root: Object3D;
  readonly mid: Object3D;
  readonly end: Object3D;
}

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const toTarget = new Vector3();
const bend = new Vector3();
const desiredMid = new Vector3();
const from = new Vector3();
const to = new Vector3();
const delta = new Quaternion();
const world = new Quaternion();
const parentWorld = new Quaternion();

/**
 * Bends `limb` so its end reaches `target` (world space), keeping the joint on the side of `pole`
 * (world point the elbow / knee should point toward). Targets out of reach are approached in a line.
 */
export function solveTwoBone(limb: Limb, target: Vector3, pole: Vector3): void {
  limb.root.getWorldPosition(a);
  limb.mid.getWorldPosition(b);
  limb.end.getWorldPosition(c);
  const upper = a.distanceTo(b);
  const lower = b.distanceTo(c);
  toTarget.subVectors(target, a);
  const reach = Math.min(Math.max(toTarget.length(), 1e-4), upper + lower - 1e-4);
  toTarget.normalize();

  // Joint direction: the pole, made perpendicular to the root→target line.
  bend.subVectors(pole, a);
  bend.addScaledVector(toTarget, -bend.dot(toTarget));
  if (bend.lengthSq() < 1e-8) bend.set(0, -1, 0);
  bend.normalize();
  const cosRoot = (upper * upper + reach * reach - lower * lower) / (2 * upper * reach);
  const sinRoot = Math.sqrt(Math.max(0, 1 - cosRoot * cosRoot));
  desiredMid.copy(a).addScaledVector(toTarget, cosRoot * upper).addScaledVector(bend, sinRoot * upper);

  rotateToward(limb.root, from.subVectors(b, a), to.subVectors(desiredMid, a));
  limb.mid.getWorldPosition(b);
  limb.end.getWorldPosition(c);
  rotateToward(limb.mid, from.subVectors(c, b), to.copy(toTarget).multiplyScalar(reach).add(a).sub(b));
}

/** Rotates `bone` (in world space) so its child direction `current` turns onto `wanted`. */
function rotateToward(bone: Object3D, current: Vector3, wanted: Vector3): void {
  if (current.lengthSq() < 1e-10 || wanted.lengthSq() < 1e-10) return;
  delta.setFromUnitVectors(current.normalize(), wanted.normalize());
  bone.getWorldQuaternion(world);
  world.premultiply(delta);
  if (bone.parent) bone.parent.getWorldQuaternion(parentWorld).invert();
  else parentWorld.identity();
  bone.quaternion.copy(parentWorld.multiply(world));
  bone.updateMatrixWorld(true);
}
