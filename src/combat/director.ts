// The melee system: who is in the fight, the lock-on, the player's stance and blades, both sides'
// controls, feedback, and the start/end of open combat. The mission owns everything else.
import type { Vector3 } from 'three';
import { events } from '../core/events';
import type { GameContext, Player } from '../core/types';
import { Arena, feet, type Victim } from './arena';
import { Armory, type Grip } from './armory';
import { type BlowHooks, Blows } from './blows';
import type { Combatant } from './combatant';
import { Effects } from './effects';
import { EnemyControl } from './enemyControl';
import { PlayerControl } from './playerControl';
import { victimBelow, victimInReach } from './reach';
import { Ranged, type RangedView } from './ranged';
import { pickLock } from './targeting';
import { timeWarp } from './timeWarp';
import type { PlayerWeapon } from './tuning';

/** Bodies closer than this to the camera (ground plane) are hidden so they don't fill the screen, m. */
const CAMERA_CLEARANCE = 0.9;
/** The strike prompt is re-evaluated this often (line-of-sight checks against every victim), s. */
const PROMPT_INTERVAL = 0.1;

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
  private promptReady = false;

  constructor(private readonly ctx: GameContext, private readonly player: Player, private readonly setup: CombatSetup) {
    this.effects = new Effects(ctx.scene);
    const known = new Set<Victim>(setup.combatants);
    this.arena = new Arena(player, this.effects, (v): v is Combatant => known.has(v));
    const blows = new Blows(this.arena, setup);
    this.rangedFire = new Ranged(ctx, this.arena, blows, this.effects, setup);
    this.playerControl = new PlayerControl(ctx, this.arena, blows, this.rangedFire, () => setup.victims());
    this.enemyControl = new EnemyControl(this.arena, blows);
    this.armory = new Armory(player.character.root);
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
    this.player.stance = this.fighting && this.player.mode !== 'dead' ? { face: this.arena.lock?.position ?? null } : null;
    this.armory.show(this.grip());
    const lock = this.fighting ? this.arena.lock : null;
    this.effects.lock(lock?.position ?? null, lock?.fighter.state === 'windup');
    this.effects.update(dt, this.ctx.camera);
    this.hideNearCamera();
    this.promptIn -= dt;
    if (!live) this.promptReady = false;
    else if (this.promptIn <= 0) {
      this.promptIn = PROMPT_INTERVAL;
      this.promptReady = this.someoneInReach();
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

  /** The strike prompt: someone in reach (or below) outside a fight (refreshed ~10 times a second). */
  strikeReady(): boolean {
    return this.promptReady;
  }

  private someoneInReach(): boolean {
    if (this.fighting || this.player.mode === 'dead') return false;
    const living = this.setup.victims();
    if (victimBelow(this.player, living, this.ctx.collision)) return true;
    return this.player.mode === 'ground' && victimInReach(this.player, living, this.ctx.collision) !== null;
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

  private updateLock(): void {
    const fighters = this.arena.fighters.filter((f) => f.alive);
    const p = this.player.position;
    const candidates = fighters.map((f) => ({ id: f.id, x: f.position.x, z: f.position.z }));
    const id = pickLock(p, this.playerControl.aim(), candidates, this.arena.lock?.id ?? null);
    this.arena.lock = fighters.find((f) => f.id === id) ?? null;
  }

  private grip(): Grip {
    if (this.arena.weapon === 'sword') return 'talwar';
    return this.fighting || this.playerControl.striking ? 'khanjar' : 'none';
  }
}
