// State shared by the two sides of a fight: the player's blades, health, streak and defence, the
// enemies in the fight and the lock, plus knockbacks that push bodies around over a few frames.
import { Vector3 } from 'three';
import type { Point } from '../core/events';
import type { Player } from '../core/types';
import { easedSpeed } from '../player/combatMoves';
import { AttackChain } from './chain';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { KillStreak } from './streak';
import { type Intent, LOCK, pickLock } from './targeting';
import { ENEMY, type PlayerWeapon } from './tuning';
import { Vitals } from './vitals';

/** Anyone a blade can reach. */
export interface Victim {
  readonly position: Vector3;
  readonly alive: boolean;
  kill(): void;
}

interface Knock {
  /** Unit direction, metres in all, seconds in all and so far. */
  x: number;
  z: number;
  metres: number;
  seconds: number;
  time: number;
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
  /** Seconds since the block now held was raised. */
  blockedFor = 0;
  /** The guards saw their officer die: they hang back for this long yet, s. */
  shaken = 0;
  private readonly knocks = new Map<Combatant, Knock>();

  constructor(readonly player: Player, readonly effects: Effects, readonly isCombatant: (v: Victim) => v is Combatant) {}

  /** Drives `who` `metres` along `yaw` in `seconds`, hardest at first (knocked back, sidestepping). */
  knock(who: Combatant, yaw: number, metres: number, seconds: number): void {
    this.knocks.set(who, { x: Math.sin(yaw), z: Math.cos(yaw), metres, seconds, time: 0 });
  }

  applyKnocks(dt: number): void {
    for (const [who, k] of this.knocks) {
      const step = easedSpeed(k.metres, k.time + dt / 2, k.seconds) * dt;
      who.push(k.x * step, k.z * step);
      k.time += dt;
      if (k.time >= k.seconds) this.knocks.delete(who);
    }
  }

  /** Nobody stands inside anybody: enemies are kept a body's width from the player and from each other. */
  separate(): void {
    const { position, mode } = this.player;
    this.fighters.forEach((f, i) => {
      if (mode !== 'dead') keepApart(position, f, 1);
      for (const other of this.fighters.slice(i + 1)) {
        keepApart(other.position, f, 0.5);
        keepApart(f.position, other, 1);
      }
    });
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
    this.blockedFor = this.shaken = 0;
    this.knocks.clear();
  }
}

/** Moves `who` out of the body at `from` by `share` of how far they overlap. */
function keepApart(from: { x: number; z: number }, who: Combatant, share: number): void {
  const dx = who.position.x - from.x;
  const dz = who.position.z - from.z;
  const apart = Math.hypot(dx, dz);
  const overlap = (ENEMY.bodyGap - apart) * share;
  if (overlap <= 0 || apart < 1e-4) return;
  who.push((dx / apart) * overlap, (dz / apart) * overlap);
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
