// Pure crowd control for a melee: one fighter at a time gets the attack turn, for one blow, with a short gap
// between attacks; everyone else holds a spread-out spot on a ring around the player.
import { wrapAngle } from '../ai/geometry';
import { ENEMY } from './tuning';

export interface Contender {
  id: number;
  distance: number;
  /** Free to take the turn (not flinching, blocking or staggered). */
  ready: boolean;
  /** On his feet and closing in, winding up (or knocked back by a block), recovering from his blow, or none of it. */
  doing: 'closing' | 'striking' | 'recovering' | 'nothing';
}

/** A second of waiting counts for this much nearness, m: the two nearest would else share all the blows between them. */
const PATIENCE = 0.6;
/** Longest a fighter may spend closing in before the turn passes on (e.g. the player is out of reach), s. */
const MAX_APPROACH = 3;

export class AttackTurns {
  /** Id of the fighter whose turn it is, or null during the gap between attacks. */
  holder: number | null = null;
  private gap = 0;
  /** Seconds the holder has been closing in, and whether he has had his blow. */
  private closing = 0;
  private struck = false;
  private last: number | null = null;
  /** Seconds since each man in the fight last had the turn, or joined it. */
  private waited = new Map<number, number>();

  constructor(private readonly rand: () => number = Math.random) {}

  /** Call every frame with the engaged fighters; returns the holder. */
  update(dt: number, contenders: readonly Contender[]): number | null {
    const current = contenders.find((c) => c.id === this.holder);
    this.closing = current?.doing === 'closing' ? this.closing + dt : 0;
    if (current?.doing === 'striking') this.struck = true;
    this.waited = new Map(contenders.map(({ id }) => [id, id === this.holder ? 0 : (this.waited.get(id) ?? 0) + dt]));
    if (current && this.keeps(current, contenders.length === 1)) return this.holder;
    if (this.holder !== null) this.release(contenders.length);
    this.gap -= dt;
    if (this.gap > 0) return null;
    const ready = contenders.filter((c) => c.ready);
    const fresh = ready.length > 1 ? ready.filter((c) => c.id !== this.last) : ready;
    const next = fresh.reduce<Contender | null>((best, c) => (!best || this.wayOff(c) < this.wayOff(best) ? c : best), null);
    if (next) {
      this.holder = next.id;
      this.last = next.id;
      this.closing = 0;
      this.struck = false;
    }
    return this.holder;
  }

  /** He has the turn until his blow is over; a man `alone` with the player strikes again and again. */
  private keeps({ doing }: Contender, alone: boolean): boolean {
    if (doing === 'striking') return true;
    if (doing === 'recovering') return alone;
    return doing === 'closing' && this.closing <= MAX_APPROACH && (alone || !this.struck);
  }

  reset(): void {
    this.holder = null;
    this.gap = 0;
    this.last = null;
    this.waited.clear();
  }

  /** How far he is from his turn, m: the nearest goes first, but nobody waits for ever. */
  private wayOff({ id, distance }: Contender): number {
    return distance - (this.waited.get(id) ?? 0) * PATIENCE;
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
