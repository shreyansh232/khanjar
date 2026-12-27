// The close view of the hold: from just off the held man's front, on whichever side nothing is in the way, so that both
// faces and the blade are seen. It lays itself over the play camera and gives it back.
import { Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { beside } from './holdPose';

/** Round from his front, rad (+ toward his left, where Arman's face is), and how far off, m; tried in this order. */
const TRIES: readonly (readonly [round: number, away: number])[] = [
  [0.75, 1.7], [1.05, 1.7], [0.45, 1.7], [0.75, 1.3], [-0.6, 1.6], [1.4, 1.4], [-1.2, 1.4], [0, 1.3],
];
/** It looks this far under the heads, and from this far over them, m. */
const DOWN = 0.14;
const OVER = 0.06;
/** Seconds to come round to it, and to give the view back. */
const IN = 0.5;
const OUT = 0.35;

const AIM = new Vector3();
const TURN = new Quaternion();
const FACE = new Matrix4();
const UP = new Vector3(0, 1, 0);

export class CloseView {
  private weight = 0;
  private readonly from = new Vector3();
  private readonly turn = new Quaternion();

  constructor(private readonly world: CollisionWorld) {}

  /** Picks where to watch `heads` (between the two) from, the held man facing `facing`. */
  choose(heads: Vector3, facing: number): void {
    const spot = ([round, away]: readonly [number, number]): Vector3 => (
      beside(heads, facing + round, [away, 0, OVER], this.from));
    const open = TRIES.find((t) => {
      const at = spot(t);
      return !this.world.solidAt(at.x, at.y, at.z) && this.world.lineOfSight(at, heads);
    });
    spot(open ?? TRIES[0]);
    AIM.copy(heads).y -= DOWN;
    this.turn.setFromRotationMatrix(FACE.lookAt(this.from, AIM, UP));
  }

  /** Every frame, after the play camera has been placed. */
  apply(camera: PerspectiveCamera, dt: number, watching: boolean): void {
    this.weight = Math.min(1, Math.max(0, this.weight + (watching ? dt / IN : -dt / OUT)));
    if (this.weight <= 0) return;
    const eased = this.weight * this.weight * (3 - 2 * this.weight);
    camera.position.lerp(this.from, eased);
    camera.quaternion.slerp(TURN.copy(this.turn), eased);
    camera.updateMatrixWorld();
  }

  reset(): void {
    this.weight = 0;
  }
}
