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
import { type Intent, LOCK, type LockCandidate, MARK_ID, meansMark, pickLock } from './targeting';
import { HELD_OFF, PLAYER, type PlayerWeapon } from './tuning';
import { Vitals } from './vitals';

/** Anyone a blade can reach. */
export interface Victim {
  readonly position: Vector3;
  readonly alive: boolean;
  /** A passer-by: a drop on him is offered only from the edge over him. */
  readonly bystander?: boolean;
  kill(): void;
  /** Rocks his body the way of a blow (unit `push`, ground plane; `force` 1: a solid cut). */
  flinch?(push: { x: number; z: number }, force: number): void;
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
  /** The mark, while he is meant over every guard: the ring, the strike prompt and the blade go to him. */
  markMeant: Victim | null = null;
  /** Outside a fight: whom a strike would hit from where he stands. */
  atHand: Victim | null = null;
  /** The player's defence this frame, set by the player's controls. */
  blocking = false;
  invulnerable = false;
  /** A blow just knocked the player out of whatever he was doing (cleared by his controls). */
  rocked = false;
  /** He has just turned the player's blade and goes straight into a cut of his own. */
  answers: Combatant | null = null;
  /** Strain on the player's guard, 0..1, and seconds since the last blow on it. */
  strain = 0;
  sinceStrained = 0;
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

  /** A guard's blow is on its way. */
  get threatened(): boolean {
    return this.fighters.some((f) => f.fighter.state === 'windup');
  }

  /** A blow held off without a parry: false when it was one too many and his guard gives way. */
  holdsOff(): boolean {
    this.strain = (this.sinceStrained > HELD_OFF.eases ? 0 : this.strain) + HELD_OFF.strain;
    this.sinceStrained = 0;
    if (this.strain < 1) return true;
    this.strain = 0;
    return false;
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
    const id = pickLock(this.player.position, intent, this.candidates(), this.lock?.id ?? null, range);
    const found = this.fighters.find((f) => f.alive && f.id === id) ?? null;
    if (found) this.lock = found;
    return found;
  }

  /** Decides between `mark`, at arm's length, and the guards a strike could reach (see `meansMark`). */
  meanMark(intent: Intent, mark: Victim | null): void {
    const held = this.markMeant ? MARK_ID : this.lock?.id ?? null;
    const meant = mark && meansMark(this.player.position, intent, mark.position, this.candidates(), held, PLAYER.lungeRange);
    this.markMeant = meant ? mark : null;
  }

  private candidates(): LockCandidate[] {
    return this.fighters.filter((f) => f.alive)
      .map((f) => ({ id: f.id, x: f.position.x, z: f.position.z, attacking: f.fighter.state === 'windup' }));
  }

  reset(): void {
    this.weapon = 'khanjar';
    this.vitals.reset();
    this.streak.break();
    this.chain.break();
    this.fighters = [];
    this.lock = this.markMeant = this.atHand = null;
    this.blocking = false;
    this.invulnerable = this.rocked = false;
    this.blockedFor = this.shaken = this.strain = 0;
    this.answers = null;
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
