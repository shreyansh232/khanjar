// The player's attack chain: presses become steps 1 → 2 → 3, a press during a step is remembered for the next,
// and a pause longer than the link window starts over at step 1.
import { COMBO } from './tuning';

export class AttackChain {
  /** 1-based step of the attack in progress or last finished; 0 before any attack. */
  step = 0;
  private remaining = 0;
  /** Seconds since the press that waits for this step to end. */
  private waiting = Infinity;
  private idle = Infinity;

  get attacking(): boolean {
    return this.remaining > 0;
  }

  /**
   * Attack pressed. Returns the step to start now (its `durations[step - 1]` begins), or 0 when
   * the press has to wait for the step under way.
   */
  press(durations: readonly number[]): number {
    if (this.remaining > 0) {
      this.waiting = 0;
      return 0;
    }
    return this.advance(durations);
  }

  /** The step a press would start now (when not mid-attack). */
  peek(durations: readonly number[]): number {
    return this.continues(durations) ? this.step + 1 : 1;
  }

  /** Advances time; returns the step a remembered press starts now, or 0. */
  tick(dt: number, durations: readonly number[]): number {
    if (this.remaining <= 0) {
      this.idle += dt;
      return 0;
    }
    this.remaining -= dt;
    this.waiting += dt;
    if (this.remaining > 0) return 0;
    this.remaining = 0;
    this.idle = 0;
    return this.waiting <= COMBO.remembers ? this.advance(durations) : 0;
  }

  /** The step under way takes `seconds` longer (he had to run in first). */
  extend(seconds: number): void {
    if (this.remaining > 0) this.remaining += seconds;
  }

  /** The chain was cut short (blocked, hurt, a different move): the next press starts at step 1. */
  break(): void {
    this.step = 0;
    this.remaining = 0;
    this.waiting = Infinity;
    this.idle = Infinity;
  }

  private advance(durations: readonly number[]): number {
    this.step = this.peek(durations);
    this.remaining = durations[this.step - 1];
    this.waiting = Infinity;
    this.idle = Infinity;
    return this.step;
  }

  private continues(durations: readonly number[]): boolean {
    return this.idle <= COMBO.linkWindow && this.step > 0 && this.step < durations.length;
  }
}
