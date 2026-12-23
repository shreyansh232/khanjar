// Carries a cut to the man it is meant for. A clip swings at nobody in particular: over the head of one who is bent
// double, short of one who leans away. Round the moment of contact the sword arm is moved until the blade meets the
// point it is sent to; the hand keeps its turn, so the cut keeps its line.
import { type Object3D, Quaternion, Vector3 } from 'three';
import { type Limb, solveTwoBone } from './ik';

/** The blade begins this far from the middle of the fist and is this long, m (the player's talwar). */
const GUARD = 0.05;
const LENGTH = 0.78;
/** A blade this near the middle of the body is on it, m; the hand is never moved farther than `most`. */
const FLESH = 0.14;
const MOST = 0.4;

const GRIP = new Vector3();
const ALONG = new Vector3();
const ACROSS = new Vector3();
const ELBOW = new Vector3();
const TURN = new Quaternion();
const PARENT = new Quaternion();

export class BladeArm {
  /** Null when the hand has no fingers to hold a sword with. */
  static of(limb: Limb): BladeArm | null {
    const side = limb.end.name.slice(-2);
    const [middle, index, pinky] = ['middle_01', 'index_01', 'pinky_01'].map((n) => limb.end.getObjectByName(n + side));
    return middle && index && pinky ? new BladeArm(limb, middle, index, pinky) : null;
  }

  private constructor(
    private readonly limb: Limb, private readonly middle: Object3D, private readonly index: Object3D, private readonly pinky: Object3D,
  ) {}

  /** Moves the hand `weight` (0..1) of the way to where the blade touches a body around `at` (world). */
  carry(at: Vector3, weight: number): void {
    const { end, mid } = this.limb;
    const way = this.toBlade(at);
    const far = way.length();
    if (far <= FLESH) return;
    way.multiplyScalar((Math.min(MOST, far - FLESH) / far) * weight);
    end.getWorldQuaternion(TURN);
    solveTwoBone(this.limb, end.getWorldPosition(GRIP).add(way), mid.getWorldPosition(ELBOW));
    end.quaternion.copy(end.parent!.getWorldQuaternion(PARENT).invert().multiply(TURN));
    end.updateMatrixWorld(true);
  }

  /** From the nearest point of the blade to `at`. */
  private toBlade(at: Vector3): Vector3 {
    this.limb.end.getWorldPosition(GRIP).lerp(this.middle.getWorldPosition(ALONG), 0.6);
    this.index.getWorldPosition(ALONG).sub(this.pinky.getWorldPosition(ACROSS)).normalize();
    const along = Math.min(GUARD + LENGTH, Math.max(GUARD, ACROSS.subVectors(at, GRIP).dot(ALONG)));
    return ACROSS.addScaledVector(ALONG, -along);
  }
}
