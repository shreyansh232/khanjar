// Turns a hand so that its fingers point one way and the back of it faces another, told from the bones of its fingers.
import { Matrix4, type Object3D, Quaternion, Vector3 } from 'three';

const FINGERS = new Vector3();
const INDEX = new Vector3();
const PINKY = new Vector3();
const HAND = new Vector3();
const BACK = new Vector3();
const SIDE = new Vector3();
const BASIS = new Matrix4();
const NOW = new Quaternion();
const WANTED = new Quaternion();
const DELTA = new Quaternion();
const PARENT = new Quaternion();

/** A frame with Y along `fingers` and Z out of the back of the hand, as near to `back` as is square to them. */
function frame(fingers: Vector3, back: Vector3, out: Quaternion): Quaternion {
  SIDE.crossVectors(fingers, back).normalize();
  return out.setFromRotationMatrix(BASIS.makeBasis(SIDE, fingers, BACK.crossVectors(SIDE, fingers)));
}

/** `weight` (0..1) of the way to `fingers` and `back` (world, unit). A hand with no fingers is left as it is. */
export function turnHand(hand: Object3D, fingers: Vector3, back: Vector3, weight: number): void {
  const suffix = hand.name.slice(-2);
  const [middle, index, pinky] = ['middle_01', 'index_01', 'pinky_01'].map((n) => hand.getObjectByName(n + suffix));
  if (!middle || !index || !pinky) return;
  hand.getWorldPosition(HAND);
  const along = FINGERS.copy(middle.getWorldPosition(FINGERS)).sub(HAND).normalize();
  const across = index.getWorldPosition(INDEX).sub(pinky.getWorldPosition(PINKY));
  // Seen from its back, fingers up, the index is on the right of a left hand and on the left of a right one.
  const out = across.cross(along).multiplyScalar(suffix === '_l' ? 1 : -1).normalize();
  frame(along, out, NOW);
  frame(FINGERS.copy(fingers), back, WANTED);
  DELTA.identity().slerp(WANTED.multiply(NOW.invert()), weight);
  hand.getWorldQuaternion(NOW).premultiply(DELTA);
  hand.quaternion.copy(hand.parent!.getWorldQuaternion(PARENT).invert().multiply(NOW));
  hand.updateMatrixWorld(true);
}
