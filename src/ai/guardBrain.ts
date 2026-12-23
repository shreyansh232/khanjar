// Pure guard decision-making: patrol → suspicious → alert → search → patrol.
// Perception comes in, an intent (where to go / look) comes out. Fighting at close range is the
// combat system's job; the brain only decides who is hunting and when the trail goes cold.
import { stepMeter } from './detection';
import type { Goal } from './pathSearch';

export type GuardState = 'patrol' | 'suspicious' | 'alert' | 'search';

export const GUARD_TUNING = {
  /** Meter level at which a guard stops to stare. */
  suspiciousAt: 0.3,
  /** Seconds without sight (out of view, or blended into a crowd) before an alerted guard gives up the chase. */
  loseSightSeconds: 5,
  searchSeconds: 5,
  /** Meter a search starts at, so a re-sighting alerts quickly. */
  searchMeter: 0.5,
  /** Chase speed, m/s: just under the player's run (4.8); his sprint (6.2) shakes a guard off on a long straight. */
  chaseSpeed: 4.7,
} as const;

export interface Perception {
  /** Meter fill per second; 0 when the guard cannot see the player. */
  rate: number;
  playerPos: Goal;
  /** Overrides how long a lost trail is searched (a whole building takes longer than a corner). */
  searchSeconds?: number;
}

export type GuardIntent =
  | { kind: 'patrol' }
  | { kind: 'watch'; at: Goal }
  | { kind: 'chase'; at: Goal }
  | { kind: 'search'; at: Goal };

/** What changed this step, for shouts and sounds. */
export type BrainChange = 'spotted' | 'lostTrail' | null;

export class GuardBrain {
  state: GuardState = 'patrol';
  meter = 0;
  /** Where the player was last seen or reported, and how long ago. */
  lastSeen: Goal = { x: 0, z: 0 };
  sinceSeen = 0;
  /** Whether that is word of the player, not merely where a body lay. */
  knowsHim = false;
  private unseenTime = 0;
  private searchTime = 0;
  private searchFor: number = GUARD_TUNING.searchSeconds;

  /** Starts hunting for someone unseen round `at` (a body found there, say). */
  search(at: Goal, seconds: number): void {
    this.lastSeen = { ...at };
    this.sinceSeen = 0;
    this.knowsHim = false;
    this.startSearch(seconds);
  }

  /** Forces the alert state (a shout, a body, a blow) with the player last seen at `at`. */
  alert(at: Goal): void {
    this.state = 'alert';
    this.meter = 1;
    this.lastSeen = { ...at };
    this.unseenTime = 0;
    this.sinceSeen = 0;
    this.knowsHim = true;
  }

  /** Advances one frame. */
  step(dt: number, p: Perception): { intent: GuardIntent; change: BrainChange } {
    const sees = p.rate > 0;
    if (sees) {
      this.lastSeen = { ...p.playerPos };
      this.knowsHim = true;
    }
    this.sinceSeen = sees ? 0 : this.sinceSeen + dt;
    if (this.state === 'alert') return this.stepAlert(dt, sees);
    this.meter = stepMeter(this.meter, p.rate, dt);
    if (this.meter >= 1) {
      this.alert(p.playerPos);
      return { intent: { kind: 'chase', at: this.lastSeen }, change: 'spotted' };
    }
    if (this.state === 'search') return { intent: this.stepSearch(dt, p.searchSeconds ?? this.searchFor), change: null };
    this.state = this.meter >= GUARD_TUNING.suspiciousAt ? 'suspicious' : 'patrol';
    const intent: GuardIntent = this.state === 'suspicious' ? { kind: 'watch', at: this.lastSeen } : { kind: 'patrol' };
    return { intent, change: null };
  }

  reset(): void {
    this.state = 'patrol';
    this.meter = 0;
    this.knowsHim = false;
    this.unseenTime = 0;
    this.searchTime = 0;
  }

  private stepAlert(dt: number, sees: boolean): { intent: GuardIntent; change: BrainChange } {
    this.unseenTime = sees ? 0 : this.unseenTime + dt;
    if (this.unseenTime < GUARD_TUNING.loseSightSeconds) {
      return { intent: { kind: 'chase', at: this.lastSeen }, change: null };
    }
    this.startSearch(GUARD_TUNING.searchSeconds);
    return { intent: { kind: 'search', at: this.lastSeen }, change: 'lostTrail' };
  }

  private startSearch(seconds: number): void {
    this.state = 'search';
    this.meter = GUARD_TUNING.searchMeter;
    this.searchTime = 0;
    this.searchFor = seconds;
  }

  private stepSearch(dt: number, seconds: number): GuardIntent {
    this.searchTime += dt;
    if (this.searchTime < seconds) return { kind: 'search', at: this.lastSeen };
    this.state = 'patrol';
    this.meter = 0;
    return { kind: 'patrol' };
  }
}
