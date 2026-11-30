// The mark's flight: run to the street end farthest from the threat, and once there keep watching.
// While the chase is in view he picks a new farthest end; after a calm spell he stops fleeing.
import type { Vec2 } from '../world/layout';
import { distanceXZ, p2, type P2 } from './geometry';

/** Street ends he runs to. */
const FLEE_POINTS: readonly Vec2[] = [[0, 39], [0, -39], [-28, 0], [28, 0]];

/** Seconds at the flee point without seeing a chase before he calms down and returns to his rounds. */
export const CALM_SECONDS = 6;

export function farthestFrom(threat: P2, points: readonly Vec2[] = FLEE_POINTS): P2 {
  return points.map(p2).reduce((best, p) => (distanceXZ(p, threat) > distanceXZ(best, threat) ? p : best));
}

export class Flight {
  goal: P2 | null = null;
  private calm = 0;

  constructor(private readonly points: readonly Vec2[] = FLEE_POINTS) {}

  /** Advances one frame; `arrived` at the current goal, `chase` in view, `threat` where the player is. */
  update(dt: number, arrived: boolean, chase: boolean, threat: P2): void {
    if (!this.goal) {
      if (chase) this.goal = farthestFrom(threat, this.points);
      return;
    }
    if (chase) this.calm = 0;
    if (!arrived) return;
    if (chase) {
      this.goal = farthestFrom(threat, this.points);
      return;
    }
    this.calm += dt;
    if (this.calm >= CALM_SECONDS) this.reset();
  }

  reset(): void {
    this.goal = null;
    this.calm = 0;
  }
}
