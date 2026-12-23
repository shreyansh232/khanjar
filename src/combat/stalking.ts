// Pure footwork of a man waiting his turn: he circles, drifts out of the player's front toward his flanks, and now
// and then steps in as if to strike, so a ring of guards is never a ring of statues.
import { wrapAngle } from '../ai/geometry';
import { ENEMY } from './tuning';

/** How far ahead along the ring he aims while circling, radians. */
const LEAD = 0.5;
/** He keeps circling one way for this long before he may turn back, s. */
const KEEP_GOING = [1.5, 4] as const;

export interface RingSpot { bearing: number; radius: number }

/** His next speed on his feet: he gathers way over a few steps and pulls up over fewer, never from one frame to the next. */
export function pace(now: number, wanted: number, dt: number): number {
  return Math.min(now + ENEMY.gather * dt, Math.max(now - ENEMY.pullUp * dt, wanted));
}

export class Stalker {
  private way: number;
  private turnIn: number;
  private feintIn: number;
  private feinting = 0;

  constructor(private readonly rand: () => number = Math.random) {
    this.way = rand() < 0.5 ? -1 : 1;
    this.turnIn = this.between(KEEP_GOING);
    this.feintIn = this.between(ENEMY.feintEvery);
  }

  /** Where he heads now: `bearing` is his own (yaw from the player), `front` the way the player faces. */
  step(dt: number, bearing: number, front: number, shaken: boolean): RingSpot {
    this.turnIn -= dt;
    if (this.turnIn <= 0) {
      this.way = -this.way;
      this.turnIn = this.between(KEEP_GOING);
    }
    const off = wrapAngle(bearing - front);
    if (Math.abs(off) < ENEMY.flank) this.way = Math.sign(off) || this.way;
    const radius = shaken ? ENEMY.shakenRadius : ENEMY.ringRadius - this.feint(dt) * ENEMY.feintDepth;
    return { bearing: wrapAngle(bearing + this.way * LEAD), radius };
  }

  /** How far into a feint he is: 0, up to 1 at its deepest, and back. */
  private feint(dt: number): number {
    this.feintIn -= dt;
    if (this.feintIn <= 0) {
      this.feintIn = this.between(ENEMY.feintEvery);
      this.feinting = ENEMY.feintTime;
    }
    this.feinting = Math.max(0, this.feinting - dt);
    return Math.sin((1 - this.feinting / ENEMY.feintTime) * Math.PI);
  }

  private between([least, most]: readonly [number, number]): number {
    return least + (most - least) * this.rand();
  }
}
