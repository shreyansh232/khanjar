// Turns the player's buttons into melee moves: the attack chain (with stealth kills, finishers and
// chain kills), the drop attack, block and counter-kill, the guard-breaking shove, the dodge, and
// switching blades. Outcomes are resolved by Blows.
import type { Vector3 } from 'three';
import { events } from '../core/events';
import type { AnimName, GameContext, Landing } from '../core/types';
import { block, dodge, strike } from '../player/combatMoves';
import { inputDirection } from '../player/locomotion';
import { type Arena, chest, feet, type Victim } from './arena';
import type { Blows, PlayerStrike } from './blows';
import type { Combatant } from './combatant';
import type { Ranged } from './ranged';
import { canBlock, canDodge, dodgeProtects } from './rules';
import { victimAtHand, victimBelow, victimInReach } from './reach';
import type { Intent } from './targeting';
import { CHAIN, COMBO, FEEL, MOVES, PARRY, PLAYER, STREAK, type PlayerWeapon } from './tuning';

/** When a move's blade lands, how long it takes, how far apart the bodies are then, and where on a man it lands. */
interface Timing { hitAt: number; duration: number; contact: number; on?: Landing; across?: number }

const CHAIN_ANIMS: Record<PlayerWeapon, readonly AnimName[]> = {
  sword: ['slash1', 'slash2', 'slash3'],
  khanjar: ['cross', 'stab', 'slash1'],
};
/** Counters reach a little farther than a strike: the attacker is already stepping in. */
const COUNTER_REACH = 3;
const KILL_DAMAGE = 1000;
/** F, or the right mouse button. */
const BLOCK_CODES = ['KeyF', 'Mouse2'] as const;
/** The guard must have been down this long for a tap to hold it up, s. */
const REST = PARRY.window;
/** Frame times add up a hair short of a round figure; that must not shift either of the above by a frame, s. */
const ROUNDING = 1e-6;

export class PlayerControl {
  /** A strike move of ours is playing (the khanjar shows in hand). */
  striking = false;
  /** A started strike can't be abandoned until its blade lands (a counter or finisher holds his victim). */
  private committed = false;
  /** The man seized for a killing blow that is under way. */
  private seized: Combatant | null = null;
  private bladeLanded = false;
  private sinceDodge = Infinity;
  /** Seconds the guard has been down. */
  private loweredFor = Infinity;
  /** Seconds an attack pressed when he could not strike (another move, a fall, a climb) is still remembered. */
  private queuedAttack = 0;

  constructor(
    private readonly ctx: GameContext, private readonly arena: Arena, private readonly blows: Blows,
    private readonly ranged: Ranged, private readonly victims: () => Victim[], private readonly marks: () => Victim[],
  ) {}

  /** A new life: no strike under way, and nothing pressed in the last one still waiting to act. */
  reset(): void {
    this.striking = this.committed = this.bladeLanded = false;
    this.sinceDodge = this.loweredFor = Infinity;
    this.queuedAttack = 0;
  }

  /** Yaw the player is pushing toward (stick / WASD, read as walking reads them), or null without input. */
  aim(): number | null {
    const { forward, strafe } = this.ctx.input.moveAxes();
    if (Math.hypot(forward, strafe) < 0.2) return null;
    const dir = inputDirection(this.arena.player.controlYaw, forward, strafe);
    return Math.atan2(dir.x, dir.z);
  }

  /** Where the player pushes and looks: what targeting goes by. */
  intent(): Intent {
    return { aim: this.aim(), view: this.arena.player.controlYaw };
  }

  /** Whom the ring, the prompt and the next strike are for; while the blade is on its way they stay with that man. */
  choose(inFight: boolean): void {
    const { lock, markMeant, fighters, player } = this.arena;
    if (this.striking && (markMeant ? markMeant.alive : lock?.alive && fighters.includes(lock))) return;
    const intent = this.intent();
    if (!this.arena.lockNearest(intent)) this.arena.lock = null;
    // With the block up the attack button counters a guard: it would not strike him.
    const strikes = inFight && !this.arena.blocking;
    this.arena.meanMark(intent, strikes ? victimInReach(player, this.marks(), this.ctx.collision) : null);
    this.arena.atHand = inFight
      ? null : victimAtHand(player, this.victims(), this.marks(), this.ctx.collision, intent, this.arena.atHand);
  }

  update(dt: number, inFight: boolean): void {
    const { player } = this.arena;
    this.sinceDodge += dt;
    this.loweredFor = this.arena.blocking ? 0 : this.loweredFor + dt;
    this.arena.blockedFor += dt;
    this.arena.sinceStrained += dt;
    if (player.mode !== 'action' || this.arena.rocked) {
      // His move is over: struck, dead or done. A man it has not killed is not held any longer.
      this.letGo();
      this.striking = false;
      this.arena.blocking = this.arena.rocked = false;
    }
    if (player.mode === 'dead') {
      this.arena.invulnerable = false;
      return;
    }
    player.reserveSpace = this.ranged.underFire;
    const buffered = this.arena.chain.tick(dt, this.durations());
    if (buffered) this.chainStep(buffered, this.pickTarget(inFight));
    this.queuedAttack = Math.max(0, this.queuedAttack - dt);
    if (this.queuedAttack > 0 && player.mode === 'ground') {
      this.queuedAttack = 0;
      this.attack(inFight);
    }
    this.readButtons(inFight);
    // After the buttons, so a dodge pressed this frame protects against a blow landing this frame.
    this.arena.invulnerable = dodgeProtects(this.sinceDodge);
  }

  /** Holds `foe` still for a killing blow. */
  private seize(foe: Combatant): void {
    foe.fighter.seize();
    this.seized = foe;
  }

  /** Lets go of the man seized, if the blow has not ended him. */
  letGo(): void {
    this.seized?.fighter.letGo();
    this.seized = null;
  }

  private readButtons(inFight: boolean): void {
    const { input } = this.ctx;
    if (input.wasPressed('KeyQ')) this.switchBlade(inFight);
    const attack = input.wasPressed('KeyE') || input.wasPressed('Mouse0');
    // A quick tap is over before the frame that hears of it. One counts when the guard has been down a moment;
    // mashed taps, coming sooner than that, raise it only for as long as each is seen held.
    const tapped = this.loweredFor >= REST - ROUNDING && BLOCK_CODES.some((code) => input.wasPressed(code));
    // Under an archer's fire Space rolls too (the player's jump stands aside); V always rolls then.
    const space = (inFight || this.ranged.underFire) && input.wasPressed('Space') && this.arena.player.gait !== 'run';
    const rollPressed = this.ranged.underFire && input.wasPressed('KeyV');
    if ((space || rollPressed) && this.dodge()) return;
    if (input.wasPressed('KeyT')) this.ranged.tryThrow();
    if (attack && this.arena.blocking) this.counter();
    else if (attack) this.attack(inFight);
    else if (input.wasPressed('KeyG')) this.shove();
    else if ((tapped || this.blockDown()) && !this.arena.blocking) this.raiseBlock(tapped);
  }

  private blockDown(): boolean {
    return BLOCK_CODES.some((code) => this.ctx.input.isDown(code));
  }

  /** Q / Y / D-pad up: the other blade. */
  private switchBlade(inFight: boolean): void {
    this.arena.weapon = this.arena.weapon === 'sword' ? 'khanjar' : 'sword';
    const drawn = this.arena.weapon === 'sword' || inFight;
    events.emit('weaponSwitch', { at: feet(this.arena.player.position), weapon: this.arena.weapon, drawn });
  }

  private attack(inFight: boolean): void {
    const { player, chain } = this.arena;
    if (this.tryDropAttack()) return;
    if (!chain.attacking && !this.pickTarget(inFight) && this.ranged.pickUp()) return;
    if (chain.attacking) {
      chain.press(this.durations());
      return;
    }
    if (player.mode !== 'ground') {
      this.queuedAttack = COMBO.remembers;
      return;
    }
    const target = this.pickTarget(inFight);
    const foe = target && this.arena.isCombatant(target) ? target : null;
    if (foe && this.canChainKill(foe)) this.killingMove(foe, 'streak');
    else if (foe?.aware && foe.fighter.finishable(this.nextDamage(), this.arena.weapon)) this.killingMove(foe, 'finisher');
    else this.chainStep(chain.press(this.durations()), target);
  }

  /** E from a roof or mid-air over someone: leap down onto them. */
  private tryDropAttack(): boolean {
    const { player } = this.arena;
    if (!(player.onRoof || player.mode === 'air')) return false;
    const below = victimBelow(player, this.victims(), this.ctx.collision);
    if (!below) return false;
    const leapt = player.performLeapStrike(below.position.clone(), () => this.land(below, this.certain('drop'), Infinity));
    if (!leapt) return false;
    this.emitSwing(1);
    this.striking = true;
    this.committed = true;
    this.bladeLanded = false;
    return true;
  }

  private chainStep(step: number, target: Victim | null): void {
    if (!step) return;
    const weapon = this.arena.weapon;
    const move = CHAIN[weapon][step - 1];
    const hit: PlayerStrike = { ...move, weapon, how: 'strike', certain: false };
    this.strikeAt(target, CHAIN_ANIMS[weapon][step - 1], move, () => this.land(target, hit, move.contact + PLAYER.slack));
    this.emitSwing(step);
  }

  /** Finisher on a weakened enemy, or a chain kill during a streak: certain and cinematic. */
  private killingMove(foe: Combatant, how: 'finisher' | 'streak'): void {
    this.seize(foe);
    this.arena.chain.break();
    const streak = how === 'streak';
    const quick = this.arena.weapon === 'khanjar';
    const anim: AnimName = streak ? 'slash3' : quick ? 'stab' : 'finisher';
    const move = streak ? { hitAt: STREAK.dash, duration: STREAK.duration, contact: MOVES.finisher.contact, on: MOVES.finisher.on }
      : quick ? MOVES.quickKill : MOVES.finisher;
    this.strikeAt(foe, anim, move, () => this.land(foe, this.certain(how), Infinity), true);
    this.emitSwing(1);
  }

  /** Attack while blocking, as a blow is about to land (or was just turned aside): a counter. It kills out of a perfect parry. */
  private counter(): void {
    const foe = this.arena.fighters
      .filter((f) => f.fighter.counterable && this.arena.distanceTo(f.position) <= COUNTER_REACH)
      .sort((a, b) => a.fighter.windupLeft - b.fighter.windupLeft)[0];
    if (!foe) return;
    const { wound: damage, force, drive } = MOVES.counter;
    const { weapon } = this.arena;
    const kills = foe.fighter.fallsToCounter(this.arena.blockedFor);
    const cut: PlayerStrike = kills ? this.certain('counter') : { weapon, damage, how: 'strike', certain: false, opens: true, force, drive };
    this.seize(foe);
    this.arena.lock = foe;
    this.arena.blocking = false;
    events.emit('counter', { at: chest(foe.position), weapon, archetype: foe.archetype, kills });
    this.strikeAt(foe, 'counter', MOVES.counter, () => this.land(foe, cut, Infinity), true);
  }

  /** G / B: shove or hilt-strike the locked enemy, breaking a raised guard. */
  private shove(): void {
    const { player } = this.arena;
    if (player.mode !== 'ground') return;
    const foe = this.arena.lockNearest(this.intent(), PLAYER.lungeRange);
    this.arena.markMeant = null; // a shove is for a guard, and the ring goes with it
    this.strikeAt(foe, 'shove', MOVES.shove, () => {
      if (foe?.alive && this.arena.distanceTo(foe.position) <= MOVES.shove.contact + PLAYER.slack) this.shoveLands(foe);
    });
    this.arena.chain.break();
  }

  private shoveLands(foe: Combatant): void {
    const p = this.arena.player.position;
    foe.provoke({ x: p.x, z: p.z });
    const result = foe.fighter.shove();
    if (result === 'shrugged') return;
    const staggered = result === 'staggered';
    events.emit('guardBreak', { at: chest(foe.position), archetype: foe.archetype, staggered });
    const away = this.arena.yawTo(foe.position);
    const way = { x: Math.sin(away), z: Math.cos(away) };
    foe.animate(staggered ? 'stagger' : 'hitChest', { once: true, restart: true });
    foe.flinch(way, staggered ? 1.3 : 0.9);
    this.arena.knock(foe, away, staggered ? MOVES.shove.breakDrive : MOVES.shove.drive, 0.35);
    this.arena.effects.kick(way, FEEL.kickHit);
  }

  /** Rolls away; true when it started. Cancels a strike's recovery (or a plain swing that hasn't landed yet). */
  private dodge(): boolean {
    const { player } = this.arena;
    const { blocking } = this.arena;
    if (!canDodge({ mode: player.mode, blocking, striking: this.striking, committed: this.committed, bladeLanded: this.bladeLanded })) {
      return false;
    }
    const lock = this.arena.lock;
    const away = lock ? this.arena.yawTo(lock.position) + Math.PI : player.yaw + Math.PI;
    const { speed, duration } = MOVES.dodge;
    if (!player.perform(dodge(this.aim() ?? away, speed, duration), true)) return false;
    this.striking = false;
    this.queuedAttack = 0;
    this.arena.blocking = false;
    this.arena.chain.break();
    this.sinceDodge = 0;
    events.emit('dodge', { at: feet(player.position), by: 'player' });
    return true;
  }

  /**
   * From the stance, or out of a strike whose blade has landed. It stays up while the key is down; `tapped`, at the
   * least for as long as a blow can still be parried, so that the shortest tap is as good as the parry window.
   */
  private raiseBlock(tapped: boolean): void {
    const { player, chain } = this.arena;
    if (!canBlock({ mode: player.mode, striking: this.striking, bladeLanded: this.bladeLanded })) return;
    const held = (): boolean => {
      const up = this.blockDown() || (tapped && this.arena.blockedFor < PARRY.window - ROUNDING);
      if (!up) this.arena.blocking = false;
      return up;
    };
    const face = (): number | undefined => (this.arena.lock ? this.arena.yawTo(this.arena.lock.position) : undefined);
    if (!player.perform(block(held, face), true)) return;
    if (this.striking) chain.break();
    this.striking = false;
    this.arena.blocking = true;
    this.arena.blockedFor = this.loweredFor = 0;
  }

  /** Starts a strike move toward `target` (stepping, or running in, to blade's length) or straight ahead. */
  private strikeAt(target: Victim | null, anim: AnimName, move: Timing, onHit: () => void, committed = false): void {
    const { player } = this.arena;
    const yaw = player.yaw;
    const gap = (): number => (target ? this.arena.distanceTo(target.position) - move.contact : 0);
    const face = (): number => (target ? this.arena.yawTo(target.position) : yaw);
    const landed = (): void => {
      this.bladeLanded = true;
      onHit();
    };
    const { lungeSpeed: stepSpeed, runInSpeed: runSpeed } = PLAYER;
    const runIn = Math.max(0, gap() - stepSpeed * move.hitAt * 0.8) / runSpeed;
    const { hitAt, duration } = move;
    const cutsAt = this.pointOf(target, move);
    if (!player.perform(strike({ anim, hitAt, duration, face, gap, stepSpeed, runIn, runSpeed, cutsAt, onHit: landed }), true)) return;
    this.arena.chain.extend(runIn);
    this.striking = true;
    this.committed = committed;
    this.bladeLanded = false;
  }

  /** Where on a fighter `move` lands, for his blade to be turned there; a shove has no blade. */
  private pointOf(target: Victim | null, { on, across = 0 }: Timing): (() => Vector3) | undefined {
    if (!on || !target || !this.arena.isCombatant(target)) return undefined;
    return () => target.part(on, across <= 0);
  }

  /** The blade arrives: resolves on the target if still within `reach`, else it cuts air. */
  private land(target: Victim | null, hit: PlayerStrike, reach: number): void {
    if (!target?.alive || this.arena.distanceTo(target.position) > reach) return;
    this.blows.playerStrike(target, hit);
  }

  /** Who a strike goes for: in a fight the mark when he is meant, else the locked guard; outside one, the man at hand. */
  private pickTarget(inFight: boolean): Victim | null {
    if (!inFight) return this.arena.atHand?.alive ? this.arena.atHand : null;
    return this.arena.markMeant?.alive ? this.arena.markMeant : this.arena.lockNearest(this.intent(), PLAYER.lungeRange);
  }

  /** During a streak: anyone close and in front, except a brute still standing firm. */
  private canChainKill(foe: Combatant): boolean {
    const brace = foe.fighter.stats.steady && foe.fighter.state !== 'stagger';
    const p = this.arena.player.position;
    return !brace && this.arena.streak.canChain(p, this.aim() ?? this.arena.yawTo(foe.position), foe.position);
  }

  private certain(how: PlayerStrike['how']): PlayerStrike {
    return { weapon: this.arena.weapon, damage: KILL_DAMAGE, how, certain: true };
  }

  private nextDamage(): number {
    const steps = CHAIN[this.arena.weapon];
    return steps[this.arena.chain.peek(this.durations()) - 1].damage;
  }

  private durations(): number[] {
    return CHAIN[this.arena.weapon].map((s) => s.duration);
  }

  private emitSwing(combo: number): void {
    events.emit('swing', { at: chest(this.arena.player.position), weapon: this.arena.weapon, by: 'player', combo });
  }
}
