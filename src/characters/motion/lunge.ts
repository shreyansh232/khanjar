// The feet of a man who throws himself into a cut. The front foot flies to where his body will stand and is down before
// the blade; the back one holds the ground until his leg is straight, and is drawn up behind him when the blow is over.
import type { Vector3 } from 'three';

/** Which foot is in front at the end of it. */
export type Lead = 'left' | 'right';

export interface Lunge {
  /** The way his body still has to go, m (world, ground plane). */
  x: number;
  z: number;
  /** Seconds until the front foot must be down; negative once it is. */
  left: number;
  leads: Lead;
}

export const LUNGE = {
  /** The back foot lets go when his hips would have to drop this far for the leg to reach, m. */
  stretch: 0.12,
  /** It is down again this long after the front foot, s. */
  drawnUp: 0.16,
  /** How high the feet are carried, m. */
  lift: 0.09,
} as const;

/** Where a foot is on its way: 0 where it left the ground, 1 where it stands again. */
interface Flight { x: number; z: number; from: number; step: number }

export class LungeFeet {
  private readonly flights: Array<Flight | null> = [null, null];

  private now: Lunge | null = null;

  /** The lunge under way: as told this frame, or, once nobody tells of it any more, until both feet are down. */
  follow(told: Lunge | null, dt: number): Lunge | null {
    const { now } = this;
    this.now = told ?? (now && now.left > -LUNGE.drawnUp ? { ...now, x: 0, z: 0, left: now.left - dt } : null);
    if (!this.now) this.flights.fill(null);
    return this.now;
  }

  /** He is off his feet, or was put somewhere else. */
  drop(): void {
    this.now = null;
    this.flights.fill(null);
  }

  /**
   * Moves foot `i` (0 the left) on. `at` is where its ball is shown and is moved along the ground; `clip` is where the clip
   * has it now, `short` how far too high his hips are for it to reach its spot. Returns the progress of its step, 1 when it stands.
   */
  move(i: 0 | 1, lunge: Lunge, at: Vector3, clip: Vector3, short: number): number {
    const leads = (i === 0) === (lunge.leads === 'left');
    let flight = this.flights[i];
    if (!flight) {
      if (!leads && short < LUNGE.stretch && lunge.left > 0) return 1;
      flight = this.flights[i] = { x: at.x, z: at.z, from: lunge.left, step: 0 };
    }
    if (flight.step >= 1) return 1;
    const lands = leads ? 0 : -LUNGE.drawnUp;
    flight.step = Math.min(1, (flight.from - lunge.left) / Math.max(1e-3, flight.from - lands));
    const share = flight.step * flight.step * (3 - 2 * flight.step);
    at.x = flight.x + (clip.x + lunge.x - flight.x) * share;
    at.z = flight.z + (clip.z + lunge.z - flight.z) * share;
    return flight.step;
  }
}
