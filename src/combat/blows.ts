// Where blades meet bodies: resolves the player's strikes on anyone and the enemies' blows on the
// player, then plays the consequences (reactions, blood and sparks, hit-stop, shake) and emits events.
import type { Vector3 } from 'three';
import { events, type KillKind } from '../core/events';
import type { AnimName } from '../core/types';
import { flinch } from '../player/combatMoves';
import { type Arena, chest, feet, toVector, type Victim } from './arena';
import type { Combatant } from './combatant';
import type { StrikeResult } from './fighter';
import { wantsSlowMo } from './rules';
import { offAim } from './targeting';
import { timeWarp } from './timeWarp';
import { ENEMY, FEEL, MOVES, type PlayerWeapon } from './tuning';

export interface BlowHooks {
  kindOf(victim: Victim): 'guard' | 'civilian' | 'target';
  /** Someone died (after effects and events). */
  onKill(victim: Victim): void;
}

export interface PlayerStrike {
  weapon: PlayerWeapon;
  damage: number;
  /** How a kill with this strike is reported. */
  how: KillKind;
  /** Can't be blocked or dodged (counter, finisher, chain kill, stealth, drop). */
  certain: boolean;
}

/** Facing cones: an enemy blow must come from in front of him; a block must face the blow. */
const BLOW_CONE = (75 * Math.PI) / 180;
const BLOCK_CONE = (100 * Math.PI) / 180;
/** Unaware enemies take this much more from a talwar. */
const AMBUSH_DAMAGE = 2;
/** A brute's blow through a raised block still does this share of its damage. */
const BROKEN_BLOCK_DAMAGE = 0.5;

export class Blows {
  constructor(private readonly arena: Arena, private readonly hooks: BlowHooks) {}

  /** The player's blade arrives at `victim`. */
  playerStrike(victim: Victim, strike: PlayerStrike): StrikeResult {
    if (!victim.alive) return 'killed';
    if (!this.arena.isCombatant(victim)) {
      this.kill(victim, strike.how, strike.weapon);
      return 'killed';
    }
    const ambush = !victim.aware && !strike.certain;
    const stealth = ambush && strike.weapon === 'khanjar';
    const damage = ambush ? strike.damage * AMBUSH_DAMAGE : strike.damage;
    const result = victim.fighter.receive({ weapon: strike.weapon, damage, certain: strike.certain || stealth });
    if (result === 'killed') this.kill(victim, stealth ? 'stealth' : strike.how, strike.weapon);
    else this.react(victim, result, strike.weapon, damage);
    return result;
  }

  /** An enemy's blow lands: whiffs, is dodged, is blocked, or hurts the player. */
  enemyBlow(foe: Combatant): void {
    const { player } = this.arena;
    const p = player.position;
    const reach = this.arena.distanceTo(foe.position) <= ENEMY.hitReach && Math.abs(p.y - foe.position.y) < 1;
    if (!reach || player.mode === 'dead' || offAim(foe.position, foe.facing, p) > BLOW_CONE) return;
    if (this.arena.invulnerable) return;
    const damage = foe.fighter.stats.damage;
    if (this.arena.blocking && offAim(p, player.yaw, foe.position) <= BLOCK_CONE) {
      const broken = foe.fighter.stats.breaksBlock;
      events.emit('parry', { at: chest(p, 1.4), weapon: this.arena.weapon, broken });
      if (broken) this.hurtPlayer(foe, damage * BROKEN_BLOCK_DAMAGE, 'stagger');
      else this.turnAside(foe);
      return;
    }
    this.hurtPlayer(foe, damage, Math.random() < 0.5 ? 'hitChest' : 'hitHead');
  }

  kill(victim: Victim, how: KillKind, weapon: PlayerWeapon): void {
    const combatant = this.arena.isCombatant(victim) ? victim : null;
    const at = chest(victim.position);
    if (combatant) {
      const thrown = how === 'counter' || how === 'finisher' || how === 'streak';
      combatant.kill(thrown ? 'knockback' : 'die');
      if (thrown) this.arena.knock(combatant, this.arena.yawTo(victim.position), 1.8, 0.35);
    } else {
      victim.kill();
    }
    if (combatant) this.arena.streak.onKill();
    const victimKind = this.hooks.kindOf(victim);
    events.emit('hit', { at, weapon, lethal: true, victim: victimKind, damage: 0, remaining: 0 });
    events.emit('kill', {
      at: feet(victim.position), victim: victimKind, stealth: how === 'stealth' || how === 'drop', how, weapon,
      streak: this.arena.streak.count,
    });
    const { effects } = this.arena;
    effects.burst('blood', toVector(at), 26);
    effects.pool(victim.position);
    effects.addShake(FEEL.shakeKill);
    timeWarp.hitStop(FEEL.hitStop * 1.4);
    const inFight = combatant !== null && this.arena.fighters.includes(combatant);
    const othersStanding = this.arena.fighters.some((f) => f !== combatant && f.alive);
    if (wantsSlowMo(how, inFight, othersStanding)) timeWarp.slowMo();
    this.hooks.onKill(victim);
  }

  /** A strike that didn't kill: flinch, block or sidestep, and he's in the fight now. */
  private react(foe: Combatant, result: StrikeResult, weapon: PlayerWeapon, damage: number): void {
    const p = this.arena.player.position;
    foe.provoke({ x: p.x, z: p.z });
    const away = this.arena.yawTo(foe.position);
    const { effects } = this.arena;
    if (result === 'hit') {
      const health = foe.fighter.health;
      events.emit('hit', { at: chest(foe.position), weapon, lethal: false, victim: 'guard', damage, remaining: health });
      effects.burst('blood', toVector(chest(foe.position)));
      effects.addShake(FEEL.shakeHit);
      timeWarp.hitStop();
      if (foe.fighter.state === 'hurt') foe.animate(Math.random() < 0.5 ? 'hitChest' : 'hitHead', { once: true, restart: true });
      this.arena.knock(foe, away, 1.2, 0.18);
    } else if (result === 'blocked') {
      events.emit('block', { at: chest(foe.position, 1.3), by: 'guard', archetype: foe.archetype });
      effects.burst('sparks', toVector(chest(foe.position, 1.3)));
      timeWarp.hitStop(FEEL.hitStop * 0.6);
      foe.animate('block', { once: true, restart: true });
      this.arena.chain.break();
    } else if (result === 'dodged') {
      events.emit('dodge', { at: feet(foe.position), by: 'guard' });
      const side = away + (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.5;
      foe.faceToward({ x: foe.position.x + Math.sin(side), z: foe.position.z + Math.cos(side) }, 1);
      foe.animate('dodge', { once: true, restart: true });
      this.arena.knock(foe, side, 3.2, ENEMY.dodge);
      this.arena.chain.break();
    }
  }

  /** A regular blow met the player's block: the attacker reels back, open to a counter. */
  private turnAside(foe: Combatant): void {
    foe.fighter.blocked();
    foe.animate('hitChest', { once: true, restart: true });
    this.arena.knock(foe, this.arena.yawTo(foe.position), 1.6, 0.2);
    this.arena.effects.burst('sparks', toVector(chest(this.arena.player.position, 1.4)));
    this.arena.effects.addShake(FEEL.shakeHit * 0.6);
    timeWarp.hitStop(FEEL.hitStop * 0.6);
  }

  /**
   * An arrow reaches the player flying along `direction`: dodged (a roll's protected moment: it passes through),
   * turned by a raised block that faces it, or it hurts.
   */
  arrowHitsPlayer(direction: Vector3, damage: number): 'hit' | 'blocked' | 'dodged' {
    const { player } = this.arena;
    if (player.mode === 'dead') return 'dodged';
    if (this.arena.invulnerable) return 'dodged';
    const from = { x: player.position.x - direction.x, z: player.position.z - direction.z };
    if (this.arena.blocking && offAim(player.position, player.yaw, from) <= BLOCK_CONE) {
      events.emit('parry', { at: chest(player.position, 1.4), weapon: this.arena.weapon, broken: false });
      this.arena.effects.burst('sparks', toVector(chest(player.position, 1.4)));
      return 'blocked';
    }
    this.damagePlayer(Math.atan2(direction.x, direction.z), damage, Math.random() < 0.5 ? 'hitChest' : 'hitHead');
    return 'hit';
  }

  private hurtPlayer(foe: Combatant, damage: number, anim: AnimName): void {
    this.damagePlayer(this.arena.yawTo(foe.position) + Math.PI, damage, anim);
  }

  /** A bad landing: `share` of the player's full health gone, with no blow to be pushed by. */
  fallHurts(share: number): void {
    if (share <= 0 || this.arena.player.mode === 'dead') return;
    this.wound(share * this.arena.vitals.max);
  }

  /** Takes `damage`, shows it, and knocks the player along `pushYaw` (or kills him). */
  private damagePlayer(pushYaw: number, damage: number, anim: AnimName): void {
    const { player, effects } = this.arena;
    const at = chest(player.position);
    const remaining = Math.max(0, this.arena.vitals.health - damage);
    events.emit('hit', { at, weapon: 'sword', lethal: remaining <= 0, victim: 'player', damage, remaining });
    effects.burst('blood', toVector(at));
    if (this.wound(damage)) player.perform(flinch(anim, pushYaw, MOVES.hurt.pushSpeed, MOVES.hurt.duration), true);
  }

  /** Health off, chain and guard broken; false when it killed him. */
  private wound(damage: number): boolean {
    const { player, vitals, effects } = this.arena;
    const health = vitals.hurt(damage);
    events.emit('playerHurt', { at: chest(player.position), damage, health, max: vitals.max });
    effects.addShake(FEEL.shakeHurt);
    timeWarp.hitStop();
    this.arena.streak.break();
    this.arena.chain.break();
    this.arena.blocking = false;
    if (vitals.dead) player.kill();
    return !vitals.dead;
  }
}
