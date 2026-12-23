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

/** A frame that took longer than this (ms) missed its turn on a 60 Hz screen. */
const LATE_MS = 21;
const STEPS = [1, 0.88, 0.76, 0.65] as const;
/** Frames looked back on: about three seconds of smooth play. */
const WINDOW = 180;
/** Frames needed before anything is decided: frame times swing by several ms, so a glance would mislead. */
const ENOUGH = 60;
/** Shares of late frames in the window: above the first the picture gives way, below the second it may grow again. */
const LATE_SHARE = { tooMany: 0.08, few: 0.01 };
/** Frames after a change of size that say nothing about it, while the new pictures are being set up. */
const SETTLING = 10;
/**
 * Whether fewer pixels help at all is tried with a big step, down to this scale, because the gain of a small one is
 * lost among those swings. It gets this long (s) to take away a quarter of the late frames; where nearly every frame
 * is late that share cannot tell, and frames have to get this much shorter instead.
 */
const TRIAL = { step: 2, seconds: 3.5, lateLeft: 0.75, nearlyAll: 0.5, meanLeft: 0.94 };
/** Seconds for which the answer holds: until then the picture goes down step by step without another trial. */
const PROVEN = 60;
/** Seconds of calm before a step up. It doubles each time, so a picture at the border settles instead of swinging. */
const CALM = { first: 12, most: 120 };
/** Seconds before fewer pixels are tried again after they did not help; doubles as well. */
const RETRY = { first: 30, most: 120 };
/** Share of the usual distances at which people turn simple when it is their number that makes frames late, not the pixels. */
const SHORT_REACH = 0.6;

/** The last frames' times (ms). */
class FrameLog {
  private readonly times = new Float32Array(WINDOW);
  private next = 0;
  count = 0;

  add(ms: number): void {
    this.times[this.next] = ms;
    this.next = (this.next + 1) % WINDOW;
    this.count = Math.min(WINDOW, this.count + 1);
  }

  clear(): void {
    this.count = this.next = 0;
  }

  get late(): number {
    let late = 0;
    for (let i = 0; i < this.count; i++) if (this.times[i] > LATE_MS) late++;
    return late;
  }

  get mean(): number {
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += this.times[i];
    return sum / Math.max(1, this.count);
  }
}

interface Pace {
  /** Share of frames that were late, 0 to 1. */
  readonly late: number;
  /** Mean frame time (ms). */
  readonly mean: number;
}

/**
 * Watches how many frames come late and answers with a resolution scale and with how far fine detail reaches. A lower
 * resolution is kept only if it helped: otherwise the picture would be blurred for nothing, and detail gives way instead.
 */
export class ResolutionGovernor {
  private readonly log = new FrameLog();
  private step = 0;
  private short = false;
  private settling = 0;
  private calm = 0;
  private calmNeeded = CALM.first;
  private trial: { readonly from: number; readonly before: Pace; left: number } | null = null;
  /** Seconds for which fewer pixels are known not to help, and how long that will be the next time. */
  private hopeless = 0;
  private retry = RETRY.first;
  /** Seconds for which they are known to help. */
  private proven = 0;

  get scale(): number { return STEPS[this.step]; }
  /** Multiplies the distances out to which people are drawn in full. */
  get reach(): number { return this.short ? SHORT_REACH : 1; }

  /** Takes one frame's time; true when the scale has changed. */
  frame(ms: number): boolean {
    if (ms > 250) return false; // a hidden tab or a loading hitch says nothing about drawing cost
    const s = ms / 1000;
    this.hopeless = Math.max(0, this.hopeless - s);
    this.proven = Math.max(0, this.proven - s);
    if (this.settling > 0) {
      this.settling--;
      return false;
    }
    this.log.add(ms);
    if (this.trial) {
      this.trial.left -= s;
      return this.trial.left <= 0 && this.judge(this.trial.from, this.trial.before);
    }
    const { count, late } = this.log;
    if (count >= ENOUGH && late > LATE_SHARE.tooMany * WINDOW) return this.relieve();
    this.calm = count === WINDOW && late <= LATE_SHARE.few * WINDOW ? this.calm + s : 0;
    return this.calm > this.calmNeeded && this.restore();
  }

  private relieve(): boolean {
    if (this.hopeless > 0 || this.step === STEPS.length - 1) {
      this.short = true;
      return false;
    }
    if (this.proven > 0) return this.moveTo(this.step + 1);
    this.trial = { from: this.step, before: this.pace(), left: TRIAL.seconds };
    return this.moveTo(Math.min(STEPS.length - 1, Math.max(TRIAL.step, this.step + 1)));
  }

  private judge(from: number, before: Pace): boolean {
    this.trial = null;
    const now = this.pace();
    const helped = before.late > TRIAL.nearlyAll ? now.mean < before.mean * TRIAL.meanLeft : now.late < before.late * TRIAL.lateLeft;
    if (helped) {
      this.proven = PROVEN;
      // All on time after a big step: half of it may be enough.
      return now.late <= LATE_SHARE.few && this.step - from > 1 && this.moveTo(this.step - 1);
    }
    this.hopeless = this.retry;
    this.retry = Math.min(RETRY.most, this.retry * 2);
    this.short = true;
    return this.moveTo(from);
  }

  private restore(): boolean {
    this.calm = 0;
    if (this.step === 0) {
      this.short = false;
      return false;
    }
    this.calmNeeded = Math.min(CALM.most, this.calmNeeded * 2);
    this.proven = PROVEN; // it was calm here: should the next size be late, the way back needs no trial
    return this.moveTo(this.step - 1);
  }

  private moveTo(step: number): boolean {
    this.step = step;
    this.settling = SETTLING;
    this.calm = 0;
    this.log.clear();
    return true;
  }

  private pace(): Pace {
    return { late: this.log.late / Math.max(1, this.log.count), mean: this.log.mean };
  }
}
