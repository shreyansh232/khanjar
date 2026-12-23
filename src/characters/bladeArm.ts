// Carries a cut to the man it is meant for. A clip swings at nobody in particular: over the head of one who is bent
// double, short of one who leans away. Round the moment of contact the sword arm is moved until the blade meets the
// point it is sent to; the hand keeps its turn, so the cut keeps its line.
import { type Object3D, Quaternion, Vector3 } from 'three';
import { type Limb, solveTwoBone } from './ik';
import { TALWAR_IN_HAND } from './template';

/** The blade begins this far from the middle of the fist and is this long, m (the player's talwar). */
const GUARD = 0.05;
const LENGTH = 0.78;
/** A blade this near the middle of the body is on it, m; the hand is never moved farther than `most`. */
const FLESH = 0.14;
const MOST = 0.4;

/** A blade carried with its tip this low (m over his feet) is turned to point ahead, a little outward (rad), at this rate, 1/s. */
const LOW = { full: 0.85, none: 1.15 } as const;
const OUTWARD = 0.12;
const TURNS = 9;

const UP = new Vector3(0, 1, 0);
const GRIP = new Vector3();
const ALONG = new Vector3();
const ACROSS = new Vector3();
const ELBOW = new Vector3();
const TURN = new Quaternion();
const ABOUT = new Quaternion();
const PARENT = new Quaternion();

export class BladeArm {
  private readonly drawn: Object3D | undefined;
  private turned = 0;

  /** Null when the hand has no fingers to hold a sword with. */
  static of(limb: Limb): BladeArm | null {
    const side = limb.end.name.slice(-2);
    const [middle, index, pinky] = ['middle_01', 'index_01', 'pinky_01'].map((n) => limb.end.getObjectByName(n + side));
    return middle && index && pinky ? new BladeArm(limb, middle, index, pinky) : null;
  }

  private constructor(
    private readonly limb: Limb, private readonly middle: Object3D, private readonly index: Object3D, private readonly pinky: Object3D,
  ) {
    this.drawn = limb.end.getObjectByName(TALWAR_IN_HAND);
  }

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

  /**
   * Out of a fight the arms swing as if empty, and a drawn sword would go through his own coat: the forearm turns until
   * the blade points ahead. `atEase` is false while a move has the arm.
   */
  bear(root: Object3D, atEase: boolean, dt: number): void {
    const wanted = atEase && this.drawn?.visible ? this.inward(root) : 0;
    this.turned += (wanted - this.turned) * (1 - Math.exp(-TURNS * dt));
    if (Math.abs(this.turned) < 1e-3) return;
    const { end } = this.limb;
    end.getWorldQuaternion(TURN).premultiply(ABOUT.setFromAxisAngle(UP, this.turned));
    end.quaternion.copy(end.parent!.getWorldQuaternion(PARENT).invert().multiply(TURN));
    end.updateMatrixWorld(true);
  }

  /** How far a low blade must turn about the vertical to point ahead, rad; 0 when it already points ahead or outward. */
  private inward(root: Object3D): number {
    this.index.getWorldPosition(ALONG).sub(this.pinky.getWorldPosition(ACROSS)).normalize();
    const tip = this.limb.end.getWorldPosition(GRIP).y + ALONG.y * LENGTH - root.position.y;
    const low = Math.min(1, Math.max(0, (LOW.none - tip) / (LOW.none - LOW.full)));
    ALONG.applyQuaternion(TURN.copy(root.quaternion).invert());
    // The sword is in his right hand (-X): a way to his left is inward.
    return -Math.max(0, Math.atan2(ALONG.x, Math.max(0, ALONG.z)) + OUTWARD) * low;
  }

  /** From the nearest point of the blade to `at`. */
  private toBlade(at: Vector3): Vector3 {
    this.limb.end.getWorldPosition(GRIP).lerp(this.middle.getWorldPosition(ALONG), 0.6);
    this.index.getWorldPosition(ALONG).sub(this.pinky.getWorldPosition(ACROSS)).normalize();
    const along = Math.min(GUARD + LENGTH, Math.max(GUARD, ACROSS.subVectors(at, GRIP).dot(ALONG)));
    return ACROSS.addScaledVector(ALONG, -along);
  }
}
