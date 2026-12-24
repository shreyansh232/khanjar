// Lowers the drawing resolution while frames run late, by simple rules, a second at a time.

/** A frame that took longer than this (ms) missed its turn on a 60 Hz screen. */
const LATE_MS = 21;
const STEPS = [1, 0.88, 0.76, 0.65] as const;
const LOWEST = STEPS.length - 1;
/** Shares of late frames in a second: above the first it was a bad one, above the second the machine is far too slow. */
const LATE = { bad: 0.1, most: 1 / 3 };
/** A scene cut, a kill or a door may cost one second. The picture gives way only when `bad` of the last `of` seconds were. */
const LASTING = { bad: 2, of: 3 };
/** Seconds between two steps down, for the first to show what it does. */
const STAY = 3;
/** Good seconds in a row before a step up is tried. The wait doubles after a try that failed, so a picture at the border settles. */
const WAIT = { first: 6, most: 60 };
/** Good seconds after which a size counts as one that holds. */
const HOLDS = 3;
/** Frames after a change of size that say nothing about it, while the new pictures are being set up. */
const SETTLING = 10;
/** Fewer pixels helped if at least this much of the lateness, or of the frame times where nearly every frame is late, has gone. */
const HELPED = { late: 0.75, mean: 0.94, nearlyAll: 0.5 };
/** Seconds before pixels are given up again after that was seen to be no help. */
const USELESS = 60;
/** Share of the usual distances at which people turn simple when it is their number that makes frames late, not the pixels. */
const SHORT_REACH = 0.6;

interface Second {
  /** Share of frames that were late, 0 to 1. */
  readonly late: number;
  /** Mean frame time (ms). */
  readonly mean: number;
}

/** Watches how many frames come late and answers with a resolution scale and with how far fine detail reaches. */
export class ResolutionGovernor {
  private step = 0;
  private short = false;
  /** The second that is running. */
  private frames = 0;
  private late = 0;
  private time = 0;
  private settling = 0;
  /** The last few seconds at this size, the newest at the end. */
  private lately: Second[] = [];
  /** Seconds at this size, and good ones in a row. */
  private here = 0;
  private calm = 0;
  private wait = WAIT.first;
  /** This size is a step up that has yet to hold. */
  private trying = false;
  /** Where the way down began and how late frames were there, to see at its end whether it was any use. */
  private top: { readonly step: number; readonly was: Second } | null = null;
  private useless = 0;
  private fighting = false;
  /** The size that held in the last fight. */
  private held = 0;

  get scale(): number { return STEPS[this.step]; }
  /** Multiplies the distances out to which people are drawn in full. */
  get reach(): number { return this.short ? SHORT_REACH : 1; }

  /** A fight begins at the size that held in the last one, instead of finding it again. True when the scale has changed. */
  fight(on: boolean): boolean {
    this.fighting = on;
    return on && this.held > this.step && this.moveTo(this.held);
  }

  /** Takes one frame's time; true when the scale has changed. */
  frame(ms: number): boolean {
    if (ms > 250) return false; // a hidden tab or a loading hitch says nothing about drawing cost
    if (this.settling > 0) {
      this.settling--;
      return false;
    }
    this.frames++;
    this.time += ms;
    if (ms > LATE_MS) this.late++;
    if (this.time < 1000) return false;
    const second = { late: this.late / this.frames, mean: this.time / this.frames };
    this.frames = this.late = this.time = 0;
    return this.judge(second);
  }

  private judge(second: Second): boolean {
    this.lately = [...this.lately, second].slice(-LASTING.of);
    this.here++;
    this.useless = Math.max(0, this.useless - 1);
    this.calm = second.late > LATE.bad ? 0 : this.calm + 1;
    if (this.fighting && this.calm >= HOLDS) this.held = this.step;
    if (this.lately.filter(({ late }) => late > LATE.bad).length >= LASTING.bad) return this.giveWay();
    return this.calm >= this.wait && this.tryMore();
  }

  private giveWay(): boolean {
    if (this.trying) {
      this.wait = Math.min(WAIT.most, this.wait * 2);
      return this.moveTo(this.step + 1);
    }
    if (this.here < STAY && this.step > 0) return false;
    if (this.useless > 0) {
      this.short = true;
      return false;
    }
    const now = mean(this.lately);
    this.top ??= { step: this.step, was: now };
    if (this.step < LOWEST) return this.moveTo(Math.min(LOWEST, this.step + (now.late > LATE.most ? 2 : 1)));
    this.short = true;
    const { step, was } = this.top;
    if (helped(was, now)) return false;
    this.useless = USELESS; // a small picture would be blurred for nothing
    return this.moveTo(step);
  }

  private tryMore(): boolean {
    this.calm = 0;
    if (this.trying) this.wait = WAIT.first; // the last step up held
    this.trying = false;
    this.top = null;
    if (this.step === 0) {
      this.short = false;
      return false;
    }
    this.moveTo(this.step - 1);
    this.trying = true;
    return true;
  }

  private moveTo(step: number): boolean {
    this.step = step;
    this.settling = SETTLING;
    this.trying = false;
    this.lately = [];
    this.here = this.calm = this.frames = this.late = this.time = 0;
    return true;
  }
}

function mean(seconds: readonly Second[]): Second {
  const of = (key: keyof Second): number => seconds.reduce((sum, s) => sum + s[key], 0) / seconds.length;
  return { late: of('late'), mean: of('mean') };
}

function helped(was: Second, now: Second): boolean {
  return was.late > HELPED.nearlyAll ? now.mean < was.mean * HELPED.mean : now.late < was.late * HELPED.late;
}
