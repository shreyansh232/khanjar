// Creeping: C on the ground puts him down and lifts him again. He goes slower and sits lower until running, jumping, a
// wall, a blow or any other move takes him.
import { smoothing } from './locomotion';

export const SNEAK = {
  /** Ground speed at full tilt, m/s. */
  speed: 1.3,
  /** How far the lens comes down with him, m, and how quickly, 1/s. */
  sink: 0.3,
  ease: 4,
} as const;

export class Sneak {
  on = false;
  private sunk = 0;

  /** `asked`: C was just pressed for it; `free`: he is on the ground, neither running nor fighting. */
  update(asked: boolean, free: boolean): void {
    this.on = free && (asked ? !this.on : this.on);
  }

  end(): void {
    this.on = false;
  }

  /** How far below its usual height the lens sits this frame, m. */
  sink(dt: number): number {
    this.sunk += ((this.on ? SNEAK.sink : 0) - this.sunk) * smoothing(SNEAK.ease, dt);
    return this.sunk;
  }
}
