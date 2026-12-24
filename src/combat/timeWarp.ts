// Game-feel time: a near-freeze of a few frames when a blow connects (hit-stop) and a short
// slow-motion beat for counters and the last kill of a fight. Timers run on real (unwarped) time.
import { FEEL } from './tuning';

export class TimeWarp {
  private stop = 0;
  private slow = 0;
  /** Seconds until the slow-motion beat begins. */
  private before = 0;

  /** Multiplier for this frame's gameplay dt. */
  get factor(): number {
    if (this.stop > 0) return FEEL.hitStopScale;
    return this.slow > 0 && this.before === 0 ? FEEL.slowMoScale : 1;
  }

  hitStop(seconds: number = FEEL.hitStop): void {
    this.stop = Math.max(this.stop, seconds);
  }

  /** The beat starts a moment after the blow, when there is a falling body to see. */
  slowMo(seconds: number = FEEL.slowMo, after: number = FEEL.slowMoAfter): void {
    if (this.slow === 0) this.before = after;
    this.slow = Math.max(this.slow, seconds);
  }

  /** Advances by real (unscaled) frame time; hit-stop runs first, then the wait for any slow-motion, then that. */
  tick(realDt: number): void {
    if (this.stop > 0) this.stop = Math.max(0, this.stop - realDt);
    else if (this.before > 0) this.before = Math.max(0, this.before - realDt);
    else this.slow = Math.max(0, this.slow - realDt);
  }

  reset(): void {
    this.stop = this.before = this.slow = 0;
  }
}

/** The one clock the player and the mission share. */
export const timeWarp = new TimeWarp();
