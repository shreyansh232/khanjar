// The sword arm. A clip cuts at nobody in particular, over a man's head or past his shoulder: round the moment of contact
// the arm is turned until the blade crosses him. Out of a fight, a drawn blade is kept clear of his own legs.
import { Euler, type Object3D, Quaternion, Vector3 } from 'three';
import type { Limb } from './ik';
import { SPEAR_IN_HAND, TALWAR_IN_HAND } from './template';

/** From the fist to the blade's tip, m (the player's talwar). */
const LENGTH = 0.8;

/** A blade carried with its tip this low (m over his feet) is turned to point ahead, a little outward (rad), at this rate, 1/s. */
const LOW = { full: 0.85, none: 1.15 } as const;
const OUTWARD = 0.12;
const TURNS = 9;
/** Fastest a turned arm goes back to its clip, rad/s. */
const LETS_GO = 6;
/** A drawn sword or a spear stills that arm to about a quarter of an empty one's swing: this much of the clip's, the rest
 * where the arm has lately been, followed at this rate, 1/s. */
const CARRIED = { swing: 0.15, follow: 1, takes: 6 } as const;

const UP = new Vector3(0, 1, 0);
const GRIP = new Vector3();
const ALONG = new Vector3();
const ACROSS = new Vector3();
const AIM = new Euler(0, 0, 0, 'YXZ');
const TURN = new Quaternion();
const ABOUT = new Quaternion();
const PARENT = new Quaternion();

export class BladeArm {
  private readonly drawn: Object3D | undefined;
  private readonly spear: Object3D | undefined;
  private turned = 0;
  /** How far the arm is being carried rather than swung, 0..1, and where its two bones have lately been. */
  private carried = 0;
  private readonly lately = [new Quaternion(), new Quaternion()] as const;
  private readonly aimed = { left: 0, down: 0 };

  /** Null when the hand has no fingers to hold a sword with. */
  static of(limb: Limb): BladeArm | null {
    const side = limb.end.name.slice(-2);
    const [index, pinky] = ['index_01', 'pinky_01'].map((n) => limb.end.getObjectByName(n + side));
    return index && pinky ? new BladeArm(limb, index, pinky) : null;
  }

  private constructor(
    private readonly limb: Limb, private readonly index: Object3D, private readonly pinky: Object3D,
  ) {
    this.drawn = limb.end.getObjectByName(TALWAR_IN_HAND);
    this.spear = limb.end.getObjectByName(SPEAR_IN_HAND);
  }

  /**
   * Turns the whole arm at the shoulder, `weight` (0..1) of `aim`: the elbow and the grip stay as the clip has them.
   * A cut broken off (he rolls away as it lands) lets go over a few frames.
   */
  turn(root: Object3D, [left, down]: readonly [left: number, down: number], weight: number, dt: number): void {
    const { aimed } = this;
    const change = Math.hypot(left * weight - aimed.left, down * weight - aimed.down);
    const letsGo = Math.hypot(left, down) * weight < Math.hypot(aimed.left, aimed.down);
    const k = letsGo ? Math.min(1, (LETS_GO * dt) / change) : 1;
    aimed.left += (left * weight - aimed.left) * k;
    aimed.down += (down * weight - aimed.down) * k;
    if (aimed.left === 0 && aimed.down === 0) return;
    const { root: shoulder } = this.limb;
    // The turn is made in his own frame, so it goes in between his facing and the arm.
    const facing = PARENT.copy(root.quaternion);
    TURN.setFromEuler(AIM.set(aimed.down, aimed.left, 0)).premultiply(facing).multiply(facing.invert());
    shoulder.getWorldQuaternion(ABOUT).premultiply(TURN);
    shoulder.quaternion.copy(shoulder.parent!.getWorldQuaternion(PARENT).invert().multiply(ABOUT));
    shoulder.updateMatrixWorld(true);
  }

  /** Stills the arm that carries a drawn sword or a spear while he walks or runs (`striding`). */
  carry(striding: boolean, dt: number): void {
    const wanted = striding && (this.drawn?.visible || this.spear?.visible) ? 1 : 0;
    this.carried += (wanted - this.carried) * (1 - Math.exp(-CARRIED.takes * dt));
    [this.limb.root, this.limb.mid].forEach((bone, i) => {
      const lately = this.lately[i];
      if (this.carried < 1e-3) lately.copy(bone.quaternion);
      else bone.quaternion.slerp(lately.slerp(bone.quaternion, 1 - Math.exp(-CARRIED.follow * dt)), (1 - CARRIED.swing) * this.carried);
    });
    if (this.carried >= 1e-3) this.limb.root.updateMatrixWorld(true);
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
}
