// Pure guard decision-making: patrol → suspicious → alert → search → patrol.
// Perception comes in, an intent (where to go / look) comes out.
import { stepMeter } from './detection';
import type { P2 } from './geometry';

export type GuardState = 'patrol' | 'suspicious' | 'alert' | 'search';

export const GUARD_TUNING = {
  /** Meter level at which a guard stops to stare. */
  suspiciousAt: 0.3,
  /** Seconds without sight before an alerted guard gives up the chase. */
  loseSightSeconds: 6,
  searchSeconds: 5,
  /** Meter a search starts at, so a re-sighting alerts quickly. */
  searchMeter: 0.5,
  catchRange: 1.2,
  catchSeconds: 0.5,
} as const;

export interface Perception {
  /** Meter fill per second; 0 when the guard cannot see the player. */
  rate: number;
  playerPos: P2;
  /** 3D distance to the player, so roofs are out of reach. */
  playerDistance: number;
}

export type GuardIntent =
  | { kind: 'patrol' }
  | { kind: 'watch'; at: P2 }
  | { kind: 'chase'; at: P2 }
  | { kind: 'search'; at: P2 };

export class GuardBrain {
  state: GuardState = 'patrol';
  meter = 0;
  private lastSeen: P2 = { x: 0, z: 0 };
  private unseenTime = 0;
  private searchTime = 0;
  private catchTime = 0;

  /** Forces the alert state (e.g. a body was seen falling). */
  alert(at: P2): void {
    this.state = 'alert';
    this.meter = 1;
    this.lastSeen = { ...at };
    this.unseenTime = 0;
    this.catchTime = 0;
  }

  /** Advances one frame; `caught` is true once the player is held long enough. */
  step(dt: number, p: Perception): { intent: GuardIntent; caught: boolean } {
    const sees = p.rate > 0;
    if (sees) this.lastSeen = { ...p.playerPos };
    if (this.state === 'alert') return this.stepAlert(dt, p, sees);
    this.meter = stepMeter(this.meter, p.rate, dt);
    if (this.meter >= 1) {
      this.alert(p.playerPos);
      return { intent: { kind: 'chase', at: this.lastSeen }, caught: false };
    }
    if (this.state === 'search') return { intent: this.stepSearch(dt), caught: false };
    this.state = this.meter >= GUARD_TUNING.suspiciousAt ? 'suspicious' : 'patrol';
    const intent: GuardIntent = this.state === 'suspicious' ? { kind: 'watch', at: this.lastSeen } : { kind: 'patrol' };
    return { intent, caught: false };
  }

  reset(): void {
    this.state = 'patrol';
    this.meter = 0;
    this.unseenTime = 0;
    this.searchTime = 0;
    this.catchTime = 0;
  }

  private stepAlert(dt: number, p: Perception, sees: boolean): { intent: GuardIntent; caught: boolean } {
    this.unseenTime = sees ? 0 : this.unseenTime + dt;
    this.catchTime = p.playerDistance <= GUARD_TUNING.catchRange ? this.catchTime + dt : 0;
    if (this.unseenTime >= GUARD_TUNING.loseSightSeconds) {
      this.state = 'search';
      this.meter = GUARD_TUNING.searchMeter;
      this.searchTime = 0;
      return { intent: { kind: 'search', at: this.lastSeen }, caught: false };
    }
    return { intent: { kind: 'chase', at: this.lastSeen }, caught: this.catchTime >= GUARD_TUNING.catchSeconds };
  }

  private stepSearch(dt: number): GuardIntent {
    this.searchTime += dt;
    if (this.searchTime < GUARD_TUNING.searchSeconds) return { kind: 'search', at: this.lastSeen };
    this.state = 'patrol';
    this.meter = 0;
    return { kind: 'patrol' };
  }
}
