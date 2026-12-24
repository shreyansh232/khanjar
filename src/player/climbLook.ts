// Where the camera looks while he climbs: above his chest, toward the next hold, up or down.
import { smoothing } from './locomotion';

/** How far above the chest the camera looks on the way up, hanging still and on the way down, m. */
const LIFT = { up: 0.6, still: 0.25, down: -0.15 } as const;
/** Vertical speed (m/s) beyond which a climber counts as going up or down. */
const MOVES = 0.4;
const EASE = 6;

export class ClimbLook {
  private lift = 0;
  private lastY = 0;

  /** The lift for this frame, eased; back to none when he is off the wall. */
  update(dt: number, y: number, climbing: boolean): number {
    const speed = dt > 0 ? (y - this.lastY) / dt : 0;
    this.lastY = y;
    const goal = !climbing ? 0 : speed > MOVES ? LIFT.up : speed < -MOVES ? LIFT.down : LIFT.still;
    this.lift += (goal - this.lift) * smoothing(EASE, dt);
    return this.lift;
  }
}
