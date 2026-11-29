// Pure player health: damage, death, and a slow refill once out of the fight for a while.
import { PLAYER } from './tuning';

export class Vitals {
  health: number = PLAYER.maxHealth;
  readonly max: number = PLAYER.maxHealth;
  private sinceHurt = Infinity;

  get dead(): boolean {
    return this.health <= 0;
  }

  /** Applies `damage`; returns the health left. */
  hurt(damage: number): number {
    this.health = Math.max(0, this.health - damage);
    this.sinceHurt = 0;
    return this.health;
  }

  /** Refills health while `calm` (no fight going on) and unhurt for a while. */
  tick(dt: number, calm: boolean): void {
    this.sinceHurt += dt;
    if (!calm || this.dead || this.sinceHurt < PLAYER.regenDelay) return;
    this.health = Math.min(this.max, this.health + PLAYER.regenRate * dt);
  }

  reset(): void {
    this.health = this.max;
    this.sinceHurt = Infinity;
  }
}
