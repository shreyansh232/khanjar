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
/** Seconds a lower resolution gets to prove itself, and the share of the old frame time it has to come under. */
const TRIAL = { seconds: 2, helped: 0.94 };
/** Seconds before fewer pixels are tried again after they did not help. */
const RETRY = 120;
/** Share of the usual distances at which people turn simple when it is their number that makes frames late, not the pixels. */
const SHORT_REACH = 0.6;
/** Seconds over which the frame time is averaged. */
const AVERAGED = 0.6;

interface Trial {
  /** Mean frame time (ms) before the step. */
  readonly before: number;
  /** Seconds until it is judged. */
  left: number;
}

/**
 * Watches frame times and answers with a resolution scale and with how far fine detail reaches. A lower resolution is
 * kept only if it made frames shorter: otherwise the picture would be blurred for nothing, and detail gives way instead.
 */
export class ResolutionGovernor {
  private step = 0;
  private short = false;
  private late = 0;
  private easy = 0;
  private upWait = PATIENCE.up;
  private mean = 0;
  private trial: Trial | null = null;
  /** Seconds for which fewer pixels are known not to help. */
  private hopeless = 0;

  get scale(): number { return STEPS[this.step]; }
  /** Multiplies the distances out to which people are drawn in full. */
  get reach(): number { return this.short ? SHORT_REACH : 1; }

  /** Takes one frame's time; true when the scale has changed. */
  frame(ms: number): boolean {
    if (ms > 250) return false; // a hidden tab or a loading hitch says nothing about drawing cost
    const s = ms / 1000;
    this.mean += (ms - this.mean) * (this.mean ? Math.min(1, s / AVERAGED) : 1);
    this.hopeless = Math.max(0, this.hopeless - s);
    if (this.trial) return this.judge(this.trial, s);
    this.late = ms > LATE_MS ? this.late + s : Math.max(0, this.late - s * 2);
    this.easy = ms < EASY_MS ? this.easy + s : Math.max(0, this.easy - s * 4);
    if (this.late > PATIENCE.down) return this.relieve();
    if (this.easy > this.upWait) return this.restore();
    return false;
  }

  private relieve(): boolean {
    this.late = this.easy = 0;
    const fewerPixels = this.hopeless === 0 && this.step < STEPS.length - 1;
    if (!fewerPixels && this.short) return false; // nothing left to give
    this.upWait = Math.min(120, this.upWait * 1.6);
    if (!fewerPixels) {
      this.short = true;
      return false;
    }
    this.trial = { before: this.mean, left: TRIAL.seconds };
    this.step++;
    return true;
  }

  private judge(trial: Trial, s: number): boolean {
    trial.left -= s;
    if (trial.left > 0) return false;
    this.trial = null;
    if (this.mean < trial.before * TRIAL.helped) return false;
    this.hopeless = RETRY;
    this.short = true;
    this.step--;
    return true;
  }

  private restore(): boolean {
    this.late = this.easy = 0;
    if (this.step === 0) {
      this.short = false;
      return false;
    }
    this.step--;
    return true;
  }
}
