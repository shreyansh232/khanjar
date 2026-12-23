// The melee system: who is in the fight, the lock-on, the player's stance and blades, both sides'
// controls, feedback, and the start/end of open combat. The mission owns everything else.
import type { Vector3 } from 'three';
import { events } from '../core/events';
import type { GameContext, Player } from '../core/types';
import { STRIKE_RANGE } from '../game/rules';
import { fallHurt } from '../player/locomotion';
import { Arena, feet, type Victim } from './arena';
import { Armory, type Grip } from './armory';
import { type BlowHooks, Blows } from './blows';
import type { Combatant } from './combatant';
import { Effects } from './effects';
import { EnemyControl } from './enemyControl';
import { PlayerControl } from './playerControl';
import { victimAhead, victimBelow } from './reach';
import { Ranged, type RangedView } from './ranged';
import { timeWarp } from './timeWarp';
import type { PlayerWeapon } from './tuning';

/** Bodies closer than this to the camera (ground plane) are hidden so they don't fill the screen, m. */
const CAMERA_CLEARANCE = 0.9;
/** The strike prompt is re-evaluated this often (line-of-sight checks against every victim), s. */
const PROMPT_INTERVAL = 0.1;
/** A civilian is only offered as a strike target this close, m. */
const CIVILIAN_REACH = 1.3;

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
  private fighting = false;
  private promptIn = 0;
  /** Who the strike prompt is about (highlighted with a ring), or null. */
  private promptVictim: Victim | null = null;

  constructor(private readonly ctx: GameContext, private readonly player: Player, private readonly setup: CombatSetup) {
    this.effects = new Effects(ctx.scene);
    const known = new Set<Victim>(setup.combatants);
    this.arena = new Arena(player, this.effects, (v): v is Combatant => known.has(v));
    const blows = new Blows(this.arena, setup);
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

  /** Runs one frame; `live` is false on the title and end screens. */
  update(dt: number, live: boolean): void {
    this.arena.fighters = live ? this.setup.combatants.filter((c) => c.engaged) : [];
    this.updateFightState();
    this.updateLock();
    if (live) this.playerControl.update(dt, this.fighting);
    this.enemyControl.update(dt);
    this.rangedFire.update(dt);
    this.arena.streak.tick(dt);
    this.arena.vitals.tick(dt, !this.fighting);
    this.player.stance = this.fighting && this.player.mode !== 'dead'
      ? { face: this.arena.lock?.position ?? null, threats: this.arena.fighters.map((f) => f.position) } : null;
    this.armory.show(this.grip());
    const lock = this.fighting ? this.arena.lock : null;
    const marked = lock ?? (this.promptVictim?.alive ? this.promptVictim : null);
    this.effects.lock(marked?.position ?? null, lock?.fighter.state === 'windup');
    this.effects.update(dt, this.ctx.camera);
    this.hideNearCamera();
    this.promptIn -= dt;
    if (!live) this.promptVictim = null;
    else if (this.promptIn <= 0) {
      this.promptIn = PROMPT_INTERVAL;
      this.promptVictim = this.strikeable();
    }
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

  /** The strike prompt: someone in reach (or below) outside a fight, or the mark in one (refreshed ~10 times a second). */
  strikeReady(): boolean {
    return this.promptVictim !== null;
  }

  /**
   * Who a strike would land on right now: someone below to drop onto, or someone in front within arm's reach.
   * Civilians only count when Arman is facing them closely (a crowd is not a target list).
   */
  private strikeable(): Victim | null {
    if (this.player.mode === 'dead') return null;
    if (this.fighting) return this.player.mode === 'ground' ? this.playerControl.markInReach() : null;
    const living = this.setup.victims();
    const below = victimBelow(this.player, living, this.ctx.collision);
    if (below) return below;
    if (this.player.mode !== 'ground') return null;
    const reachOf = (v: Victim): number => (this.setup.kindOf(v) === 'civilian' ? CIVILIAN_REACH : STRIKE_RANGE);
    return victimAhead(this.player, living, this.ctx.collision, reachOf);
  }

  reset(): void {
    if (this.fighting) events.emit('combatEnd', { at: feet(this.player.position), outcome: 'escaped' });
    this.arena.reset();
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

  /** The ring follows what the player means; while his blade is on its way it stays on the man it is meant for. */
  private updateLock(): void {
    const { lock } = this.arena;
    if (this.playerControl.striking && lock?.alive && this.arena.fighters.includes(lock)) return;
    if (!this.arena.lockNearest(this.playerControl.intent())) this.arena.lock = null;
  }

  private grip(): Grip {
    if (this.arena.weapon === 'sword') return 'talwar';
    return this.fighting || this.playerControl.striking ? 'khanjar' : 'none';
  }
}
