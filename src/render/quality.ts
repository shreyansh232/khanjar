// What each picture quality costs, and a governor that lowers the drawing resolution when frames run late.
import type { Quality } from '../core/settings';

export interface QualityLevel {
  readonly maxPixelRatio: number;
  readonly samples: number;
  readonly shadowMap: number;
  /** Contact shading in corners and creases. */
  readonly occlusion: boolean;
  /** Visible shafts of light through dusty air. */
  readonly shafts: boolean;
}

export const QUALITY: Record<Quality, QualityLevel> = {
  high: { maxPixelRatio: 1.5, samples: 4, shadowMap: 4096, occlusion: true, shafts: true },
  medium: { maxPixelRatio: 1.25, samples: 2, shadowMap: 2048, occlusion: true, shafts: false },
  low: { maxPixelRatio: 1, samples: 0, shadowMap: 1024, occlusion: false, shafts: false },
};

const LATE_MS = 21;
const EASY_MS = 17.6;
const STEPS = [1, 0.88, 0.76, 0.65] as const;
/** Seconds of late frames before stepping down, and of easy ones before trying a step up. */
const PATIENCE = { down: 1.5, up: 12 };

/** Watches frame times and answers with a resolution scale. Climbing back that fails is not tried again for longer. */
export class ResolutionGovernor {
  private step = 0;
  private late = 0;
  private easy = 0;
  private upWait = PATIENCE.up;

  get scale(): number { return STEPS[this.step]; }

  /** Takes one frame's time; true when the scale has changed. */
  frame(ms: number): boolean {
    if (ms > 250) return false; // a hidden tab or a loading hitch says nothing about drawing cost
    this.late = ms > LATE_MS ? this.late + ms / 1000 : Math.max(0, this.late - ms / 500);
    this.easy = ms < EASY_MS ? this.easy + ms / 1000 : Math.max(0, this.easy - ms / 250);
    if (this.late > PATIENCE.down && this.step < STEPS.length - 1) return this.move(1);
    if (this.easy > this.upWait && this.step > 0) return this.move(-1);
    return false;
  }

  private move(by: 1 | -1): boolean {
    if (by === 1) this.upWait = Math.min(120, this.upWait * 1.6);
    this.step += by;
    this.late = this.easy = 0;
    return true;
  }
}
