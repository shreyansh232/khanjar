// The player's attack chain: presses become steps 1 → 2 → 3, a press near the end of a step is
// buffered into the next, and a pause longer than the link window starts over at step 1.
import { COMBO } from './tuning';

export class AttackChain {
  /** 1-based step of the attack in progress or last finished; 0 before any attack. */
  step = 0;
  private remaining = 0;
  private queued = false;
  private idle = Infinity;

  get attacking(): boolean {
    return this.remaining > 0;
  }

  /**
   * Attack pressed. Returns the step to start now (its `durations[step - 1]` begins), or 0 when
   * the press was buffered or came too early to count.
   */
  press(durations: readonly number[]): number {
    if (this.remaining > 0) {
      if (this.remaining <= COMBO.bufferWindow) this.queued = true;
      return 0;
    }
    return this.advance(durations);
  }

  /** The step a press would start now (when not mid-attack). */
  peek(durations: readonly number[]): number {
    return this.continues(durations) ? this.step + 1 : 1;
  }

  /** Advances time; returns the buffered step to start now, or 0. */
  tick(dt: number, durations: readonly number[]): number {
    if (this.remaining <= 0) {
      this.idle += dt;
      return 0;
    }
    this.remaining -= dt;
    if (this.remaining > 0) return 0;
    this.remaining = 0;
    this.idle = 0;
    if (!this.queued) return 0;
    this.queued = false;
    return this.advance(durations);
  }

  /** The step under way takes `seconds` longer (he had to run in first). */
  extend(seconds: number): void {
    if (this.remaining > 0) this.remaining += seconds;
  }

  /** The chain was cut short (blocked, hurt, a different move): the next press starts at step 1. */
  break(): void {
    this.step = 0;
    this.remaining = 0;
    this.queued = false;
    this.idle = Infinity;
  }

  private advance(durations: readonly number[]): number {
    this.step = this.peek(durations);
    this.remaining = durations[this.step - 1];
    this.idle = Infinity;
    return this.step;
  }

  private continues(durations: readonly number[]): boolean {
    return this.idle <= COMBO.linkWindow && this.step > 0 && this.step < durations.length;
  }
}
