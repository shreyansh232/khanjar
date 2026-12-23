// Pure crowd control for a melee: one fighter at a time gets the attack turn, with a short gap
// between attacks; everyone else holds a spread-out spot on a ring around the player.
import { wrapAngle } from '../ai/geometry';
import { ENEMY } from './tuning';

export interface Contender {
  id: number;
  distance: number;
  /** Free to take the turn (not flinching, blocking or staggered). */
  ready: boolean;
  /** Approaching (see `approachTimedOut`) or mid-attack; the turn is kept while true. */
  busy: boolean;
}

/** Longest a fighter may spend closing in before the turn passes on (e.g. the player is out of reach). */
const MAX_APPROACH = 3;

export class AttackTurns {
  /** Id of the fighter whose turn it is, or null during the gap between attacks. */
  holder: number | null = null;
  private gap = 0;
  private held = 0;
  private last: number | null = null;

  constructor(private readonly rand: () => number = Math.random) {}

  /** Call every frame with the engaged fighters; returns the holder. */
  update(dt: number, contenders: readonly Contender[]): number | null {
    const current = contenders.find((c) => c.id === this.holder);
    this.held += dt;
    if (current?.busy) return this.holder;
    if (this.holder !== null) this.release(contenders.length);
    this.gap -= dt;
    if (this.gap > 0) return null;
    const ready = contenders.filter((c) => c.ready);
    const fresh = ready.length > 1 ? ready.filter((c) => c.id !== this.last) : ready;
    const next = fresh.reduce<Contender | null>((best, c) => (!best || c.distance < best.distance ? c : best), null);
    if (next) {
      this.holder = next.id;
      this.last = next.id;
      this.held = 0;
    }
    return this.holder;
  }

  /** True while the holder has been closing in too long without starting a blow. */
  approachTimedOut(): boolean {
    return this.held > MAX_APPROACH;
  }

  reset(): void {
    this.holder = null;
    this.gap = 0;
    this.last = null;
  }

  private release(around: number): void {
    this.holder = null;
    const [min, max] = ENEMY.attackGap;
    this.gap = (min + (max - min) * this.rand()) * (around >= 3 ? ENEMY.crowdGap : 1);
  }
}

/** Minimum angle between two waiting fighters on the ring, radians. */
const MIN_SPREAD = (55 * Math.PI) / 180;

/**
 * Bearings (yaw from the player) for waiting fighters, nudged apart so nobody crowds a neighbour.
 * Each keeps roughly its current bearing, so the ring doesn't reshuffle every frame.
 */
export function spreadBearings(bearings: readonly number[]): number[] {
  const out = [...bearings];
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const gap = wrapAngle(out[j] - out[i]);
        if (Math.abs(gap) >= MIN_SPREAD) continue;
        const push = (MIN_SPREAD - Math.abs(gap)) / 2;
        const sign = gap === 0 ? (j % 2 ? 1 : -1) : Math.sign(gap);
        out[i] = wrapAngle(out[i] - sign * push);
        out[j] = wrapAngle(out[j] + sign * push);
      }
    }
  }
  return out;
}
