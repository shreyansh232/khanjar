// Moves and animates the enemies in a fight: one at a time steps in, winds up (stance, glint, then the
// swing) and strikes; the others hold spread-out spots on a ring around the player, facing him.
import { events } from '../core/events';
import { type Arena, chest, feet } from './arena';
import type { Blows } from './blows';
import type { Combatant } from './combatant';
import { offAim } from './targeting';
import { AttackTurns, spreadBearings } from './turns';
import { ENEMY } from './tuning';

/** Waiting fighters walk to their ring spot, running when far off. */
const RING_WALK = 1.6;
const RING_RUN = 3.6;
const RING_SLACK = 0.5;
/** An attacker only starts his wind-up once he faces the player this squarely. */
const ATTACK_FACING = (35 * Math.PI) / 180;

export class EnemyControl {
  private readonly turns = new AttackTurns();
  /** Fighters whose swing clip has started during the current wind-up. */
  private readonly swinging = new Set<Combatant>();

  constructor(private readonly arena: Arena, private readonly blows: Blows) {}

  update(dt: number): void {
    const { fighters } = this.arena;
    this.arena.applyKnocks(dt);
    const timedOut = this.turns.approachTimedOut();
    const holder = this.turns.update(dt, fighters.map((f) => ({
      id: f.id,
      distance: this.arena.distanceTo(f.position),
      ready: f.fighter.state === 'ready',
      busy: f.fighter.attacking || (f.fighter.state === 'ready' && !timedOut),
    })));
    const waiting = fighters.filter((f) => f.id !== holder);
    const bearings = spreadBearings(waiting.map((f) => this.arena.yawTo(f.position)));
    waiting.forEach((f, i) => this.step(f, dt, false, bearings[i]));
    for (const f of fighters) if (f.id === holder) this.step(f, dt, true, 0);
  }

  reset(): void {
    this.turns.reset();
    this.swinging.clear();
  }

  private step(f: Combatant, dt: number, hasTurn: boolean, bearing: number): void {
    if (f.fighter.step(dt) === 'impact') this.blows.enemyBlow(f);
    const player = this.arena.player.position;
    const state = f.fighter.state;
    if (state !== 'windup') this.swinging.delete(f);
    if (state === 'ready') {
      if (hasTurn) this.approach(f, dt);
      else this.hold(f, bearing, dt);
    } else if (state === 'windup') {
      f.faceToward(player, dt);
      this.windup(f);
    } else if (state !== 'dodge' && state !== 'dead') {
      f.faceToward(player, dt);
    }
  }

  /** Closes in on the player, then starts the telegraphed wind-up. */
  private approach(f: Combatant, dt: number): void {
    const player = this.arena.player.position;
    const distance = this.arena.distanceTo(f.position);
    if (distance > ENEMY.strikeDistance) {
      f.moveToward(player, f.fighter.stats.approachSpeed, dt);
      f.animate(distance > 3.5 ? 'run' : 'walk');
      return;
    }
    f.faceToward(player, dt);
    f.animate('guard');
    if (offAim(f.position, f.facing, player) > ATTACK_FACING || !f.fighter.beginAttack()) return;
    events.emit('windup', { at: feet(f.position), archetype: f.archetype, seconds: f.fighter.stats.windup });
    this.arena.effects.flash(f.swordHand());
  }

  /** Stance first, then the swing clip timed so its blade lands as the wind-up ends. */
  private windup(f: Combatant): void {
    if (this.swinging.has(f)) return;
    if (f.fighter.windupLeft > f.fighter.stats.swingImpact) {
      f.animate('guard');
      return;
    }
    this.swinging.add(f);
    f.animate('heavy', { once: true, restart: true });
    events.emit('swing', { at: chest(f.position), weapon: 'sword', by: 'guard', combo: 0 });
  }

  /** Waits his turn on the ring at `bearing` (yaw from the player), facing the player once there. */
  private hold(f: Combatant, bearing: number, dt: number): void {
    const player = this.arena.player.position;
    const spot = {
      x: player.x + Math.sin(bearing) * ENEMY.ringRadius,
      z: player.z + Math.cos(bearing) * ENEMY.ringRadius,
    };
    const off = Math.hypot(spot.x - f.position.x, spot.z - f.position.z);
    if (off > RING_SLACK) {
      const far = off > 3;
      f.moveToward(spot, far ? RING_RUN : RING_WALK, dt);
      f.animate(far ? 'run' : 'walk');
      return;
    }
    f.faceToward(player, dt);
    f.animate('guard');
  }
}
