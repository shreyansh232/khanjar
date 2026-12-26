// Where blades meet bodies: resolves the player's strikes on anyone and the enemies' blows on the
// player, then plays the consequences (bodies driven the way of the blow, blood and sparks, hit-stop, the camera's
// jolt) and emits events.
import type { Vector3 } from 'three';
import { events, type KillKind } from '../core/events';
import type { Landing, PlayerAction } from '../core/types';
import { driven } from '../player/combatMoves';
import { type Arena, chest, feet, toVector, type Victim } from './arena';
import type { Combatant } from './combatant';
import type { StrikeResult } from './fighter';
import { wantsSlowMo } from './rules';
import { offAim } from './targeting';
import { timeWarp } from './timeWarp';
import { ENEMY, FEEL, GUARD_CUTS, HARD_BLOW, MOVES, PARRY, type PlayerWeapon } from './tuning';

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
  /** Goes through any guard and leaves whoever survives it reeling (a counter out of a plain block). */
  opens?: boolean;
  /** What it does to a body that survives it; see StrikeStep. */
  drive?: number;
  across?: number;
  force?: number;
  strain?: number;
  on?: Landing;
}

/** Two blades meet this far out from what was struck at, toward the man who struck, m. */
const MEET_OUT = 0.4;
/** What a killing blow does to the body (a great one throws him), and what an enemy's does to the player: force, and share of the push sideways. */
const KILLING_FORCE = 1.5;
const THROWING_FORCE = 2.2;
const ENEMY_BLOW = { force: 1, bruteForce: 1.8, across: 0.4 } as const;
/** An agile guard slips this far to the side of a strike, m. */
const SIDESTEP = 1.4;

/** Facing cones: an enemy blow must come from in front of him; a block must face the blow. */
const BLOW_CONE = (75 * Math.PI) / 180;
const BLOCK_CONE = (100 * Math.PI) / 180;
/** Unaware enemies take this much more from a talwar. */
const AMBUSH_DAMAGE = 2;
/** A brute's blow through a raised block still does this share of its damage. */
const BROKEN_BLOCK_DAMAGE = 0.5;

/** Where the blade met on its way to `part` from a man at `from`: `part` is moved there and returned. */
function meeting(part: Vector3, from: Vector3): Vector3 {
  return part.add(from.clone().sub(part).setY(0).setLength(MEET_OUT));
}

/** The clip a man takes a blow in from the waist up. */
function hitAnim(on: Landing): 'hitHead' | 'hitChest' {
  return on === 'high' ? 'hitHead' : 'hitChest';
}

/** Where the cut `foe` has under way lands, and how it goes across (as a strike's `across`, seen from the player). */
function guardCut(foe: Combatant): { on: Landing; across: number } {
  const { on, fromLeft } = GUARD_CUTS[foe.fighter.answering ? 'answer' : 'heavy'];
  return { on, across: fromLeft ? -ENEMY_BLOW.across : ENEMY_BLOW.across };
}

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
    const result = victim.fighter.receive({
      weapon: strike.weapon, damage, certain: strike.certain || stealth, opens: strike.opens, force: strike.force, strain: strike.strain,
      alone: this.arena.fighters.filter((f) => f.alive).length < 2,
    });
    if (result === 'killed') this.kill(victim, stealth ? 'stealth' : strike.how, strike.weapon);
    else this.react(victim, result, strike, damage);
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
      const parried = this.arena.blockedFor <= PARRY.window;
      const broken = foe.fighter.stats.breaksBlock || (!parried && !this.arena.holdsOff());
      events.emit('parry', { at: chest(p, 1.4), weapon: this.arena.weapon, broken, perfect: parried && !broken });
      if (broken) this.hurtPlayer(foe, damage * BROKEN_BLOCK_DAMAGE);
      else this.turnAside(foe, parried);
      return;
    }
    this.hurtPlayer(foe, damage);
  }

  kill(victim: Victim, how: KillKind, weapon: PlayerWeapon): void {
    const combatant = this.arena.isCombatant(victim) ? victim : null;
    const at = chest(victim.position);
    const thrown = how === 'counter' || how === 'finisher' || how === 'streak';
    if (combatant && thrown) this.arena.knock(combatant, this.arena.yawTo(victim.position), 0.6, 0.35);
    victim.kill();
    victim.flinch?.(this.wayTo(victim), thrown ? THROWING_FORCE : KILLING_FORCE);
    if (combatant) this.arena.streak.onKill(how);
    if (combatant?.archetype === 'brute') this.arena.shaken = ENEMY.shaken;
    const victimKind = this.hooks.kindOf(victim);
    events.emit('hit', { at, weapon, lethal: true, victim: victimKind, damage: 0, remaining: 0 });
    events.emit('kill', {
      at: feet(victim.position), victim: victimKind, stealth: how === 'stealth' || how === 'drop', how, weapon,
      streak: this.arena.streak.count,
    });
    const { effects } = this.arena;
    effects.burst('blood', toVector(at), 26);
    effects.pool(victim.position);
    effects.kick(this.wayTo(victim), FEEL.kickHard);
    timeWarp.hitStop(FEEL.hardHitStop);
    const inFight = combatant !== null && this.arena.fighters.includes(combatant);
    const othersStanding = this.arena.fighters.some((f) => f !== combatant && f.alive);
    if (wantsSlowMo(how, inFight, othersStanding)) timeWarp.slowMo();
    this.hooks.onKill(victim);
  }

  /** Unit vector (ground plane) from the player to `who`, swung sideways by `across` (+ toward the player's right). */
  private wayTo(who: Victim, across = 0): { x: number; z: number } {
    const yaw = this.arena.yawTo(who.position) - Math.atan(across);
    return { x: Math.sin(yaw), z: Math.cos(yaw) };
  }

  /** A strike that didn't kill: he is rocked, blocks or sidesteps, and he's in the fight now. */
  private react(foe: Combatant, result: StrikeResult, strike: PlayerStrike, damage: number): void {
    const p = this.arena.player.position;
    foe.provoke({ x: p.x, z: p.z });
    if (result === 'hit') this.wounds(foe, strike, damage);
    else if (result === 'blocked') this.meetsBlade(foe, strike);
    else if (result === 'broken') this.battersDown(foe, strike);
    else if (result === 'dodged') this.slips(foe);
  }

  private wounds(foe: Combatant, strike: PlayerStrike, damage: number): void {
    const { drive = 0.3, across = 0, force = 1, on = 'mid', weapon } = strike;
    const { effects } = this.arena;
    const hard = force >= HARD_BLOW;
    const way = this.wayTo(foe, across);
    events.emit('hit', { at: chest(foe.position), weapon, lethal: false, victim: 'guard', damage, remaining: foe.fighter.health });
    effects.burst('blood', toVector(chest(foe.position)), hard ? 26 : 18);
    effects.kick(way, hard ? FEEL.kickHard : FEEL.kickHit);
    timeWarp.hitStop(hard ? FEEL.hardHitStop : FEEL.hitStop);
    foe.flinch(way, force, on);
    if (foe.fighter.state !== 'hurt' && !strike.opens) return;
    foe.animate(hard ? 'stagger' : hitAnim(on), { once: true, restart: true });
    this.arena.knock(foe, Math.atan2(way.x, way.z), drive, hard ? 0.45 : 0.24);
    this.cutsBack(foe);
  }

  /** Steel on steel: sparks, his guard gives, and the player is thrown back from it. */
  private meetsBlade(foe: Combatant, { on = 'mid', across = 0 }: PlayerStrike): void {
    const { arena } = this;
    const met = meeting(foe.part(on, across <= 0), arena.player.position);
    events.emit('block', { at: chest(foe.position, 1.3), by: 'guard', archetype: foe.archetype });
    this.clash(foe, met, FEEL.hitStop);
    foe.animate('block', { once: true, restart: true });
    foe.flinch(this.wayTo(foe, across), 0.8, 'blade', met);
    arena.knock(foe, arena.yawTo(foe.position), 0.2, 0.2);
    arena.chain.break();
    this.jolted(foe, 0.8, across, 'blade', met);
    this.rock(driven('hitChest', arena.yawTo(foe.position) + Math.PI, MOVES.recoil.push, MOVES.recoil.duration));
    this.cutsBack(foe);
  }

  /** Straight from a blow into one of his own, if he can and no other man's is on its way. */
  private cutsBack(foe: Combatant): void {
    if (!this.arena.threatened && foe.fighter.answer()) this.arena.answers = foe;
  }

  /** His guard gives way under one blow too many. */
  private battersDown(foe: Combatant, { on = 'mid', across = 0 }: PlayerStrike): void {
    const met = meeting(foe.part(on, across <= 0), this.arena.player.position);
    events.emit('guardBreak', { at: chest(foe.position), archetype: foe.archetype, staggered: true });
    this.clash(foe, met, FEEL.hardHitStop);
    foe.animate('stagger', { once: true, restart: true });
    foe.flinch(this.wayTo(foe, across), HARD_BLOW, 'blade', met);
    this.arena.knock(foe, this.arena.yawTo(foe.position), 0.8, 0.4);
  }

  private slips(foe: Combatant): void {
    events.emit('dodge', { at: feet(foe.position), by: 'guard' });
    const side = this.arena.yawTo(foe.position) + (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.5;
    foe.faceToward({ x: foe.position.x + Math.sin(side), z: foe.position.z + Math.cos(side) }, 1);
    foe.animate('dodge', { once: true, restart: true });
    this.arena.knock(foe, side, SIDESTEP, ENEMY.dodge);
    this.arena.chain.break();
  }

  /** Sparks where the two blades meet, and a small jolt. */
  private clash(foe: Combatant, met: Vector3, stop: number): void {
    const { effects } = this.arena;
    effects.burst('sparks', met);
    effects.kick(this.wayTo(foe), FEEL.kickBlock);
    timeWarp.hitStop(stop);
  }

  /** Rocks the player away from `foe`, as a blow that lands `on` him does, or blades that meet at `met`. */
  private jolted(foe: Combatant, force: number, across: number, on: Landing, met?: Vector3): void {
    const way = this.wayTo(foe, across);
    this.arena.player.character.flinch({ x: -way.x, z: -way.z }, force, on, met);
  }

  /** A regular blow met the player's block: the attacker is thrown back, reeling if the parry was perfectly timed. */
  private turnAside(foe: Combatant, perfect: boolean): void {
    const { player } = this.arena;
    const { on, across } = guardCut(foe);
    const met = meeting(player.character.part(on, across < 0), foe.position);
    foe.fighter.blocked(perfect);
    this.clash(foe, met, perfect ? FEEL.hardHitStop : FEEL.hitStop);
    if (perfect) this.arena.effects.flash(toVector(chest(this.arena.player.position, 1.4)), FEEL.parryFlash);
    foe.animate(perfect ? 'stagger' : 'hitChest', { once: true, restart: true });
    foe.flinch(this.wayTo(foe, across), perfect ? 1.8 : 1.1, 'blade', met);
    this.arena.knock(foe, this.arena.yawTo(foe.position), perfect ? 0.7 : 0.35, 0.3);
    this.jolted(foe, perfect ? 0.4 : 0.9, across, 'blade', met);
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
    const away = Math.atan2(direction.x, direction.z);
    player.character.flinch(direction, ENEMY_BLOW.force, 'mid');
    this.damagePlayer(damage, driven('hitChest', away, MOVES.hurt.push * 0.4, MOVES.hurt.duration));
    return 'hit';
  }

  private hurtPlayer(foe: Combatant, damage: number): void {
    const { hurt } = MOVES;
    const brute = foe.archetype === 'brute';
    const back = this.arena.yawTo(foe.position) + Math.PI;
    const { on, across } = guardCut(foe);
    this.jolted(foe, brute ? ENEMY_BLOW.bruteForce : ENEMY_BLOW.force, across, on);
    this.arena.effects.kick({ x: Math.sin(back), z: Math.cos(back) }, FEEL.kickHurt);
    this.damagePlayer(damage, brute ? driven('stagger', back, hurt.brutePush, hurt.bruteDuration)
      : driven(hitAnim(on), back, hurt.push, hurt.duration));
  }

  /** A bad landing: `share` of the player's full health gone, with no blow to be pushed by. */
  fallHurts(share: number): void {
    if (share <= 0 || this.arena.player.mode === 'dead') return;
    this.wound(share * this.arena.vitals.max);
  }

  /** Takes `damage`, shows it, and drives the player back with `move` (or kills him). */
  private damagePlayer(damage: number, move: PlayerAction): void {
    const { player, effects } = this.arena;
    const at = chest(player.position);
    const remaining = Math.max(0, this.arena.vitals.health - damage);
    events.emit('hit', { at, weapon: 'sword', lethal: remaining <= 0, victim: 'player', damage, remaining });
    effects.burst('blood', toVector(at));
    if (this.wound(damage)) this.rock(move);
  }

  /** Cuts short whatever the player was doing: he cannot act again until `move` is over. */
  private rock(move: PlayerAction): void {
    if (this.arena.player.perform(move, true)) this.arena.rocked = true;
  }

  /** Health off, chain and guard broken; false when it killed him. */
  private wound(damage: number): boolean {
    const { player, vitals } = this.arena;
    const health = vitals.hurt(damage);
    events.emit('playerHurt', { at: chest(player.position), damage, health, max: vitals.max });
    timeWarp.hitStop(FEEL.hardHitStop);
    this.arena.streak.break();
    this.arena.chain.break();
    this.arena.blocking = false;
    if (vitals.dead) player.kill();
    return !vitals.dead;
  }
}
