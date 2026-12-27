// A hand laid flat: turns the wrist so the palm lies against a wall with the fingers up it, or on a top with the fingers ahead.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);
const FINGERS = new Vector3();
const OUT = new Vector3();
const SIDE = new Vector3();
const BASIS = new Matrix4();
const GOAL = new Quaternion();
const PARENT = new Quaternion();

/** The frame of a hand: fingers along Y, the palm facing against Z. */
function frame(fingers: Vector3, back: Vector3, out: Quaternion): Quaternion {
  SIDE.crossVectors(fingers, back).normalize();
  return out.setFromRotationMatrix(BASIS.makeBasis(SIDE, fingers, OUT.crossVectors(SIDE, fingers)));
}

export class Palm {
  /** The hand's own frame, seen from its bone. */
  private readonly own = new Quaternion();

  /** Null when the hand has no fingers to tell its palm by. The skeleton must be at rest. */
  static of(hand: Object3D): Palm | null {
    const side = hand.name.slice(-2);
    const [middle, index, pinky] = ['middle_01', 'index_01', 'pinky_01'].map((n) => hand.getObjectByName(n + side));
    return middle && index && pinky ? new Palm(hand, middle.position, index.position, pinky.position, side === '_l') : null;
  }

  private constructor(private readonly hand: Object3D, middle: Vector3, index: Vector3, pinky: Vector3, left: boolean) {
    const fingers = middle.clone().normalize();
    const across = index.clone().sub(pinky);
    // Fingers up and the back of the hand toward you, the index is on the right of a left hand, on the left of a right one.
    const back = across.cross(fingers).multiplyScalar(left ? 1 : -1).normalize();
    frame(fingers, back, this.own).invert();
  }

  /** Lays it `ease` (0..1) of the way onto stone facing `normal` (unit: level, or straight up); he faces `ahead`. */
  lay(normal: Vector3, ahead: Vector3, ease: number): void {
    this.turn(FINGERS.copy(normal.y > 0.5 ? ahead : UP), normal, ease);
  }

  /** Turns it `ease` of the way so that its fingers lie along `fingers` and the back of it faces `back`. */
  turn(fingers: Vector3, back: Vector3, ease: number): void {
    const { hand } = this;
    frame(fingers, back, GOAL).multiply(this.own);
    hand.parent!.getWorldQuaternion(PARENT).invert();
    hand.quaternion.slerp(PARENT.multiply(GOAL), ease);
    hand.updateMatrixWorld(true);
  }
}
