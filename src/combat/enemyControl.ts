// Moves and animates the enemies in a fight: one at a time steps in, winds up (stance, glint, then the swing) and
// steps into his blow; the others circle, always facing the player (see stalking.ts).
import type { P2 } from '../ai/geometry';
import { events } from '../core/events';
import { LONG_STEP, stepSpeed, stillToGo } from '../player/combatMoves';
import { type Arena, chest, feet } from './arena';
import type { Blows } from './blows';
import type { Combatant } from './combatant';
import type { FighterState } from './fighter';
import { pace, Stalker } from './stalking';
import { offAim } from './targeting';
import { AttackTurns, type Contender, spreadBearings } from './turns';
import { ENEMY, GUARD_CUTS, READ } from './tuning';

/** Farther than this from where he should be, a man runs there, m and m/s. */
const RUNS_FROM = 2.2;
const RUN_SPEED = 3.6;
/** An attacker only starts his wind-up once he faces the player this squarely. */
const ATTACK_FACING = (35 * Math.PI) / 180;

/** What a man's state means for whose turn it is. */
const DOING: Partial<Record<FighterState, Contender['doing']>> = { ready: 'closing', windup: 'striking', recoil: 'striking', recover: 'recovering' };

export class EnemyControl {
  private readonly turns = new AttackTurns();
  private readonly stalkers = new Map<Combatant, Stalker>();
  /** Fighters whose swing clip has started during the current wind-up. */
  private readonly swinging = new Set<Combatant>();
  /** Those who throw themselves into the blow they are winding up. */
  private readonly lunging = new Set<Combatant>();
  /** How fast each man on his feet is going, m/s. */
  private readonly speeds = new Map<Combatant, number>();

  constructor(private readonly arena: Arena, private readonly blows: Blows) {}

  update(dt: number): void {
    const { arena } = this;
    const { fighters } = arena;
    arena.applyKnocks(dt);
    arena.shaken = Math.max(0, arena.shaken - dt);
    const holder = this.turns.update(dt, fighters.map((f) => ({
      id: f.id,
      distance: arena.distanceTo(f.position),
      ready: f.fighter.state === 'ready' && arena.shaken === 0 && !f.fighter.underTheBlade,
      doing: DOING[f.fighter.state] ?? 'nothing',
    })));
    const waiting = fighters.filter((f) => f.id !== holder);
    const bearings = spreadBearings(waiting.map((f) => arena.yawTo(f.position)));
    waiting.forEach((f, i) => this.step(f, dt, false, bearings[i]));
    for (const f of fighters) if (f.id === holder) this.step(f, dt, true, 0);
  }

  reset(): void {
    this.turns.reset();
    this.swinging.clear();
    this.lunging.clear();
    this.stalkers.clear();
    this.speeds.clear();
  }

  private step(f: Combatant, dt: number, hasTurn: boolean, bearing: number): void {
    if (f.fighter.step(dt) === 'impact') this.blows.enemyBlow(f);
    if (this.arena.answers === f) {
      this.arena.answers = null;
      this.announce(f);
    }
    const player = this.arena.player.position;
    const state = f.fighter.state;
    if (state !== 'windup') {
      this.swinging.delete(f);
      this.lunging.delete(f);
    }
    if (state !== 'ready') this.speeds.delete(f);
    if (state === 'ready') {
      if (hasTurn) this.approach(f, dt);
      else this.circle(f, bearing, dt);
    } else if (state === 'windup') {
      this.windup(f, dt);
    } else if (state !== 'dodge' && state !== 'dead' && state !== 'stagger') {
      f.faceToward(player, dt);
    }
  }

  /** Closes in on the player, then starts the telegraphed wind-up. */
  private approach(f: Combatant, dt: number): void {
    const player = this.arena.player.position;
    const distance = this.arena.distanceTo(f.position);
    const far = distance > ENEMY.ringRadius + 1;
    const left = Math.max(0, distance - ENEMY.strikeDistance + ENEMY.settle);
    this.walk(f, player, Math.min(far ? RUN_SPEED : f.fighter.stats.approachSpeed, left * ENEMY.easeIn), dt);
    f.animate(far ? 'run' : 'guard');
    // One blow at a time: he lets another man's land first.
    if (distance > ENEMY.strikeDistance || this.arena.threatened) return;
    if (offAim(f.position, f.facing, player) > ATTACK_FACING || !f.fighter.beginAttack()) return;
    this.announce(f);
  }

  /** The tell of a coming blow. Another man coming at him also breaks the player's run of kills. */
  private announce(f: Combatant): void {
    this.arena.streak.break();
    events.emit('windup', { at: feet(f.position), archetype: f.archetype, seconds: f.fighter.windupLeft });
    this.arena.effects.flash(f.swordHand());
  }

  /** Stance first, then the swing timed so its blade lands as the wind-up ends, stepping in with the blow. */
  private windup(f: Combatant, dt: number): void {
    const { windupLeft, stats } = f.fighter;
    const player = this.arena.player.position;
    // The last moment is committed: a man who steps aside then is missed.
    if (windupLeft > ENEMY.commit) f.faceToward(player, dt);
    if (windupLeft < ENEMY.lungeTime) this.stepIn(f, windupLeft, dt);
    const { answering } = f.fighter;
    const into = answering ? 'answer' : 'heavy';
    f.gather(windupLeft, answering ? READ.answer : stats.windup, into);
    // His blade goes for where the player is; once the blow is committed, for where he was.
    const { on, fromLeft } = GUARD_CUTS[answering ? 'answer' : 'heavy'];
    f.cutFor(windupLeft, windupLeft > ENEMY.commit ? this.arena.player.character.part(on, fromLeft) : undefined);
    if (this.swinging.has(f)) return;
    if (windupLeft > (answering ? READ.swing : stats.swingImpact)) {
      // An answer comes straight out of the block or the wound he is still showing.
      if (!answering) f.animate('guard');
      return;
    }
    this.swinging.add(f);
    f.animate(into, { once: true, restart: true });
    events.emit('swing', { at: chest(f.position), weapon: 'sword', by: 'guard', combo: 0 });
  }

  /** Steps along the way he faces so that he is at blade's length when the blow lands. */
  private stepIn(f: Combatant, left: number, dt: number): void {
    const gap = this.arena.distanceTo(f.position) - ENEMY.contact;
    const step = stepSpeed(gap, left, ENEMY.lungeSpeed) * dt;
    const [x, z] = [Math.sin(f.facing), Math.cos(f.facing)];
    if (step > 0) f.nudge(x * step, z * step);
    if (gap > LONG_STEP) this.lunging.add(f);
    if (!this.lunging.has(f)) return;
    const { metres, left: until } = stillToGo(gap - step, left);
    f.lunge({ x: x * metres, z: z * metres, left: until, into: f.fighter.answering ? 'answer' : 'heavy' });
  }

  /** Waits his turn: circles the player at `bearing` (yaw from him), facing him all the while. */
  private circle(f: Combatant, bearing: number, dt: number): void {
    const { player } = this.arena;
    let stalker = this.stalkers.get(f);
    if (!stalker) this.stalkers.set(f, (stalker = new Stalker()));
    const spot = stalker.step(dt, bearing, player.yaw, this.arena.shaken > 0);
    const at = {
      x: player.position.x + Math.sin(spot.bearing) * spot.radius,
      z: player.position.z + Math.cos(spot.bearing) * spot.radius,
    };
    const far = Math.hypot(at.x - f.position.x, at.z - f.position.z) > RUNS_FROM;
    this.walk(f, at, far ? RUN_SPEED : ENEMY.circleSpeed, dt);
    f.animate(far ? 'run' : 'guard');
  }

  /** On his way to `goal` at up to `wanted` m/s, eyes on the player. */
  private walk(f: Combatant, goal: P2, wanted: number, dt: number): void {
    const speed = pace(this.speeds.get(f) ?? 0, wanted, dt);
    this.speeds.set(f, speed);
    f.moveToward(goal, speed, dt, this.arena.player.position);
  }
}
