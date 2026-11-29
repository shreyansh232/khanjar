// Pure kill streak: after a kill, an attack on another enemy close by and in front is an instant kill.
// Each chained kill restarts the window; taking a hit breaks the streak.
import { offAim } from './targeting';
import { STREAK } from './tuning';

export class KillStreak {
  /** Kills in the current streak. */
  count = 0;
  private left = 0;

  get active(): boolean {
    return this.left > 0;
  }

  onKill(): void {
    this.count++;
    this.left = STREAK.window;
  }

  break(): void {
    this.count = 0;
    this.left = 0;
  }

  tick(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.break();
  }

  /** True when an attack aimed along `aim` from `origin` would chain-kill whoever stands at `at`. */
  canChain(origin: { x: number; z: number }, aim: number, at: { x: number; z: number }): boolean {
    const reach = Math.hypot(at.x - origin.x, at.z - origin.z);
    return this.active && reach <= STREAK.range && offAim(origin, aim, at) <= STREAK.cone;
  }
}
