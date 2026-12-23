// State shared by the two sides of a fight: the player's blades, health, streak and defence, the
// enemies in the fight and the lock, plus knockbacks that push bodies around over a few frames.
import { Vector3 } from 'three';
import type { Point } from '../core/events';
import type { Player } from '../core/types';
import { AttackChain } from './chain';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { KillStreak } from './streak';
import { type Intent, LOCK, pickLock } from './targeting';
import type { PlayerWeapon } from './tuning';
import { Vitals } from './vitals';

/** Anyone a blade can reach. */
export interface Victim {
  readonly position: Vector3;
  readonly alive: boolean;
  /** A passer-by: a drop on him is offered only from the edge over him. */
  readonly bystander?: boolean;
  kill(): void;
}

interface Knock {
  vx: number;
  vz: number;
  left: number;
}

export class Arena {
  weapon: PlayerWeapon = 'khanjar';
  readonly vitals = new Vitals();
  readonly streak = new KillStreak();
  readonly chain = new AttackChain();
  /** Living enemies fighting the player this frame. */
  fighters: Combatant[] = [];
  lock: Combatant | null = null;
  /** The player's defence this frame, set by the player's controls. */
  blocking = false;
  invulnerable = false;
  private readonly knocks = new Map<Combatant, Knock>();

  constructor(readonly player: Player, readonly effects: Effects, readonly isCombatant: (v: Victim) => v is Combatant) {}

  /** Slides `who` along `yaw` at `speed` for `seconds` (knocked back, sidestepping). */
  knock(who: Combatant, yaw: number, speed: number, seconds: number): void {
    this.knocks.set(who, { vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, left: seconds });
  }

  applyKnocks(dt: number): void {
    for (const [who, k] of this.knocks) {
      const step = Math.min(dt, k.left);
      who.push(k.vx * step, k.vz * step);
      k.left -= dt;
      if (k.left <= 0) this.knocks.delete(who);
    }
  }

  /** Yaw from the player to `at`. */
  yawTo(at: { x: number; z: number }): number {
    const p = this.player.position;
    return Math.atan2(at.x - p.x, at.z - p.z);
  }

  distanceTo(at: { x: number; z: number }): number {
    const p = this.player.position;
    return Math.hypot(at.x - p.x, at.z - p.z);
  }

  /** Moves the lock to the enemy the player means within `range` m, and returns him; the lock stays when nobody is. */
  lockNearest(intent: Intent, range: number = LOCK.range): Combatant | null {
    const standing = this.fighters.filter((f) => f.alive);
    const candidates = standing.map((f) => ({
      id: f.id, x: f.position.x, z: f.position.z, attacking: f.fighter.state === 'windup',
    }));
    const id = pickLock(this.player.position, intent, candidates, this.lock?.id ?? null, range);
    const found = standing.find((f) => f.id === id) ?? null;
    if (found) this.lock = found;
    return found;
  }

  reset(): void {
    this.weapon = 'khanjar';
    this.vitals.reset();
    this.streak.break();
    this.chain.break();
    this.fighters = [];
    this.lock = null;
    this.blocking = false;
    this.invulnerable = false;
    this.knocks.clear();
  }
}

/** A plain copy of a position at chest height, for event payloads. */
export function chest(v: Vector3, height = 1.2): Point {
  return { x: v.x, y: v.y + height, z: v.z };
}

export function feet(v: Vector3): Point {
  return { x: v.x, y: v.y, z: v.z };
}

export function toVector(p: Point): Vector3 {
  return new Vector3(p.x, p.y, p.z);
}
