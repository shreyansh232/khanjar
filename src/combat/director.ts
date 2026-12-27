// The melee system: who is in the fight, the lock-on, the player's stance and blades, both sides'
// controls, feedback, and the start/end of open combat. The mission owns everything else.
import type { Vector3 } from 'three';
import { events } from '../core/events';
import type { GameContext, Player } from '../core/types';
import { fallHurt } from '../player/locomotion';
import { Arena, feet, type Victim } from './arena';
import { Armory, type Grip } from './armory';
import { type BlowHooks, Blows } from './blows';
import type { Combatant } from './combatant';
import { Effects } from './effects';
import { EnemyControl } from './enemyControl';
import { PlayerControl } from './playerControl';
import { victimBelow } from './reach';
import { Ranged, type RangedView } from './ranged';
import { timeWarp } from './timeWarp';
import type { PlayerWeapon } from './tuning';

/** Bodies closer than this to the camera (ground plane) are hidden so they don't fill the screen, m. */
const CAMERA_CLEARANCE = 0.9;

/** Read-only snapshot for the HUD and e2e tests. */
export interface CombatView {
  readonly inFight: boolean;
  readonly weapon: PlayerWeapon;
  readonly health: number;
  readonly maxHealth: number;
  /** Index of the locked enemy in the combatant list, or -1. */
  readonly lockIndex: number;
  readonly streak: number;
  readonly blocking: boolean;
  /** Throwing knives and arrows. */
  readonly ranged: RangedView;
}

export interface CombatSetup extends BlowHooks {
  /** Everyone who fights back (guards), in a fixed order. */
  combatants: readonly Combatant[];
  /** Everyone a blade can reach this frame (living guards, the mark, civilians). */
  victims(): Victim[];
}

export class Combat implements CombatView {
  private readonly arena: Arena;
  private readonly effects: Effects;
  private readonly armory: Armory;
  private readonly playerControl: PlayerControl;
  private readonly enemyControl: EnemyControl;
  private readonly rangedFire: Ranged;
  private readonly blows: Blows;
  private fighting = false;
  /** His hands have been on stone since he last stood on his feet: the blades stay where they ride. */
  private stowed = false;
  /** Who the strike prompt is about (highlighted with a ring), or null. */
  private promptVictim: Victim | null = null;

  constructor(private readonly ctx: GameContext, private readonly player: Player, private readonly setup: CombatSetup) {
    this.effects = new Effects(ctx.scene);
    const known = new Set<Victim>(setup.combatants);
    this.arena = new Arena(player, this.effects, (v): v is Combatant => known.has(v));
    const blows = this.blows = new Blows(this.arena, setup);
    this.rangedFire = new Ranged(ctx, this.arena, blows, this.effects, setup);
    this.playerControl = new PlayerControl(ctx, this.arena, blows, this.rangedFire, () => setup.victims(),
      () => setup.victims().filter((v) => setup.kindOf(v) === 'target'));
    this.enemyControl = new EnemyControl(this.arena, blows);
    this.armory = new Armory(player.character.root);
    events.on('land', ({ speed, cushion = 'none' }) => blows.fallHurts(fallHurt(speed, cushion)));
  }

  get inFight(): boolean { return this.fighting; }
  get weapon(): PlayerWeapon { return this.arena.weapon; }
  get health(): number { return this.arena.vitals.health; }
  get maxHealth(): number { return this.arena.vitals.max; }
  get lockIndex(): number { return this.arena.lock ? this.setup.combatants.indexOf(this.arena.lock) : -1; }
  get streak(): number { return this.arena.streak.count; }
  get blocking(): boolean { return this.arena.blocking; }
  get ranged(): RangedView { return this.rangedFire; }

  /** Puts a knife cache in the world at `at` (feet position). */
  addKnifeCache(at: Vector3): void { this.rangedFire.addCache(at); }

  /** The knife that was already at his throat. */
  slay(victim: Victim): void {
    this.blows.kill(victim, 'stealth', 'khanjar');
  }

  /** Runs one frame; `live` is false on the title and end screens. */
  update(dt: number, live: boolean): void {
    this.arena.fighters = live ? this.setup.combatants.filter((c) => c.engaged) : [];
    this.updateFightState();
    this.playerControl.choose(this.fighting);
    if (live) this.playerControl.update(dt, this.fighting);
    else this.playerControl.letGo();
    this.enemyControl.update(dt);
    this.rangedFire.update(dt);
    this.arena.streak.tick(dt);
    this.arena.vitals.tick(dt, !this.fighting);
    this.player.stance = this.fighting && this.player.mode !== 'dead'
      ? { face: this.arena.lock?.position ?? null, threats: this.arena.fighters.map((f) => f.position) } : null;
    this.stowed = this.player.clinging || (this.stowed && this.player.mode !== 'ground');
    this.armory.show(this.grip());
    const lock = this.fighting ? this.arena.lock : null;
    const { markMeant } = this.arena;
    const marked = markMeant ?? lock ?? (this.promptVictim?.alive ? this.promptVictim : null);
    this.effects.lock(marked?.position ?? null, !markMeant && lock?.fighter.state === 'windup');
    this.effects.update(dt, this.ctx.camera);
    this.hideNearCamera();
    // Every frame: the prompt and the ring never name anyone but whom a press would strike.
    this.promptVictim = live ? this.strikeable() : null;
  }

  /** Enemies circling behind the player can stand where the camera is; hide whoever it is inside. */
  private hideNearCamera(): void {
    const eye = this.ctx.camera.position;
    for (const c of this.setup.combatants) {
      const p = c.position;
      const inside = Math.hypot(eye.x - p.x, eye.z - p.z) < CAMERA_CLEARANCE && eye.y < p.y + 2.1;
      c.setShown(!inside);
    }
  }

  /** The strike prompt: the man at hand (or below) outside a fight, or the mark in one. */
  strikeReady(): boolean {
    return this.promptVictim !== null;
  }

  /** The prompt is about a man worth striking, not a passer-by who happens to stand there: what lessons go by. */
  foeAtHand(): boolean {
    return this.promptVictim !== null && !this.promptVictim.bystander;
  }

  /** Who a strike would land on right now: someone below to drop onto, else the man at arm's length. */
  private strikeable(): Victim | null {
    if (this.player.mode === 'dead') return null;
    if (this.fighting) return this.player.mode === 'ground' ? this.arena.markMeant : null;
    const below = victimBelow(this.player, this.setup.victims(), this.ctx.collision);
    if (below) return below;
    return this.player.mode === 'ground' && this.arena.atHand?.alive ? this.arena.atHand : null;
  }

  reset(): void {
    if (this.fighting) events.emit('combatEnd', { at: feet(this.player.position), outcome: 'escaped' });
    this.arena.reset();
    this.playerControl.reset();
    this.enemyControl.reset();
    this.rangedFire.reset();
    this.effects.clear();
    this.fighting = false;
    this.player.stance = null;
    timeWarp.reset();
  }

  private updateFightState(): void {
    const engaged = this.arena.fighters.length > 0 && this.player.mode !== 'dead';
    if (engaged === this.fighting) return;
    this.fighting = engaged;
    const at = feet(this.player.position);
    if (engaged) {
      events.emit('combatStart', { at, enemies: this.arena.fighters.length });
      if (this.arena.weapon === 'khanjar') this.drawSword();
      return;
    }
    const outcome = this.player.mode === 'dead' ? 'died'
      : this.setup.combatants.some((c) => c.alive && c.aware) ? 'escaped' : 'won';
    events.emit('combatEnd', { at, outcome });
  }

  /** A fight starts with the talwar in hand; Q still switches back. */
  private drawSword(): void {
    this.arena.weapon = 'sword';
    events.emit('weaponSwitch', { at: feet(this.player.position), weapon: 'sword', drawn: true });
  }

  private grip(): Grip {
    // A blow struck on the way down still shows its blade.
    if (this.stowed && !this.playerControl.striking) return 'none';
    if (this.arena.weapon === 'sword') return 'talwar';
    return this.fighting || this.playerControl.striking ? 'khanjar' : 'none';
  }
}
