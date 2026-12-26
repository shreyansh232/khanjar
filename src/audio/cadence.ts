// Footstep timing from distance travelled, so steps stay locked to how fast the player moves.
import type { Gait } from '../core/types';

/** Metres between footfalls. */
export const STRIDE: Record<Exclude<Gait, 'idle' | 'sneak'>, number> = { walk: 0.7, run: 1.1 };

export class StrideTracker {
  private travelled = 0;

  /** Feeds in ground distance covered this frame; returns how many footfalls to sound (usually 0 or 1). */
  advance(distance: number, gait: Exclude<Gait, 'sneak'>): number {
    if (gait === 'idle') {
      this.travelled = STRIDE.walk * 0.6; // first step lands soon after moving off
      return 0;
    }
    this.travelled += distance;
    let steps = 0;
    while (this.travelled >= STRIDE[gait]) {
      this.travelled -= STRIDE[gait];
      steps++;
    }
    return steps;
  }
}
