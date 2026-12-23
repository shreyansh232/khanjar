// Pure kill streak. It has to be earned: a counter-kill or a kill nobody saw coming opens it, then the next few
// attacks on men close by and in front kill outright. A blow taken, or another guard starting his, ends it.
import type { KillKind } from '../core/events';
import { offAim } from './targeting';
import { STREAK } from './tuning';

const OPENS: ReadonlySet<KillKind> = new Set(['counter', 'stealth', 'drop']);

export class KillStreak {
  /** Kills in the current chain, the one that opened it included. */
  count = 0;
  private left = 0;
  private chained = 0;

  get active(): boolean {
    return this.left > 0;
  }

  onKill(how: KillKind): void {
    this.count = this.active ? this.count + 1 : 1;
    if (OPENS.has(how)) this.chained = 0;
    else if (how === 'streak') this.chained++;
    else return;
    this.left = this.chained < STREAK.chained ? STREAK.window : 0;
  }

  break(): void {
    this.count = 0;
    this.left = 0;
    this.chained = 0;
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
