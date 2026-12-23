// The ranged half of combat: Arman's throwing knives (soft-lock, flight, kills, pickups, caches) and the
// archers' arrows (flight, hits on the player, sticking in the world). Melee lives in director.ts.
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { GameContext } from '../core/types';
import { strike } from '../player/combatMoves';
import { type Arena, chest, feet, type Victim } from './arena';
import { aimVelocity, leadAim } from './ballistics';
import type { BlowHooks, Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { Pickups } from './pickups';
import { type Flight, Projectiles, type Target } from './projectiles';
import { KnifeKit, pickThrowTarget } from './throwing';
import { RANGED } from './tuning';

const { knife, arrow } = RANGED;
/** The throw: the knife leaves the hand this long after the move starts, and the move lasts this long, s. */
const RELEASE_AT = 0.14;
const THROW_DURATION = 0.42;
const KILL_DAMAGE = 1000;
/** An arrow this close to the player whooshes, m. */
const WHOOSH_RANGE = 9;
const CHEST = 1.2;
/** Knives that stick in a wall higher than this above the thrower fall to its foot, m. */
const REACHABLE = 1.6;
/** How quickly a victim's measured velocity follows his movement, 1/s. */
const VELOCITY_SMOOTHING = 8;
/** Measured speeds above this are a teleport or a restart, not running, m/s. */
const MAX_TRACKED_SPEED = 7;

type Who = Victim | 'player';

interface Aim {
  target: Victim | null;
  yaw: number;
}

/** Read-only snapshot for the HUD and e2e tests. */
export interface RangedView {
  readonly knives: number;
  readonly maxKnives: number;
  readonly arrowsInFlight: number;
  readonly arrowsStuck: number;
  readonly knivesInFlight: number;
  readonly knivesLying: number;
  readonly caches: number;
  /** An archer is drawing at the player, or an arrow is in the air. */
  readonly underFire: boolean;
}

interface Motion {
  last: Vector3;
  velocity: Vector3;
}

export class Ranged implements RangedView {
  readonly kit = new KnifeKit();
  private readonly projectiles: Projectiles;
  private readonly pickups: Pickups;
  private readonly motion = new Map<Victim, Motion>();
  private targets: Target<Who>[] = [];
  private sinceThrow = Infinity;
  private readonly playerBody: Target<Who>;

  constructor(
    private readonly ctx: GameContext, private readonly arena: Arena, private readonly blows: Blows,
    private readonly effects: Effects, private readonly setup: BlowHooks & { combatants: readonly Combatant[]; victims(): Victim[] },
  ) {
    this.projectiles = new Projectiles(ctx.scene, ctx.collision);
    this.pickups = new Pickups(ctx.scene);
    this.playerBody = { who: 'player', position: arena.player.position, radius: arrow.radius, height: arrow.height };
    // An arrow frozen in the air through a scene would land the moment it ended.
    events.on('cutsceneStart', () => this.projectiles.dropArrows());
    events.on('arrowDraw', ({ at, stage }) => this.effects.flash(new Vector3(at.x, at.y, at.z), stage === 'start' ? 0.7 : 1.1));
  }

  get knives(): number { return this.kit.count; }
  get maxKnives(): number { return RANGED.knife.max; }
  get arrowsInFlight(): number { return this.projectiles.arrowsInFlight; }
  get arrowsStuck(): number { return this.projectiles.arrowsStuck; }
  get knivesInFlight(): number { return this.projectiles.knivesInFlight; }
  get knivesLying(): number { return this.pickups.lying; }
  get caches(): number { return this.pickups.caches; }
  get underFire(): boolean {
    return this.setup.combatants.some((c) => c.alive && c.drawing) || this.projectiles.arrowsInFlight > 0;
  }

  addCache(at: Vector3): void {
    this.pickups.addCache(at);
  }

  update(dt: number): void {
    this.sinceThrow += dt;
    this.trackMotion(dt);
    for (const c of this.setup.combatants) {
      const shot = c.takeShot();
      if (!shot) continue;
      events.emit('arrowLoose', { at: feet(shot.from) });
      this.projectiles.launch('arrow', shot.from, shot.velocity);
    }
    this.targets = this.victimTargets();
    this.projectiles.update<Who>(dt, {
      bodies: (kind) => (kind === 'arrow' ? this.playerTargets() : this.targets),
      body: (flight, target, point) => (flight.kind === 'arrow' ? this.arrowStrikes(flight) : this.knifeStrikes(flight, target.who as Victim, point)),
      world: (flight, point, surface) => (flight.kind === 'arrow' ? this.arrowLands(flight, point, surface) : this.knifeLands(flight, point, surface)),
    });
    this.whoosh();
    this.pickups.update(dt);
    if (this.arena.player.mode !== 'dead') this.collect(knife.pickupRadius);
  }

  /** T: throws a knife at the soft-locked victim or straight ahead; false when it can't start. */
  tryThrow(): boolean {
    const { player } = this.arena;
    if (player.mode !== 'ground' || this.sinceThrow < knife.cooldown || this.kit.count <= 0) return false;
    const aim = this.pickAim();
    const face = (): number => (aim.target?.alive ? this.arena.yawTo(aim.target.position) : aim.yaw);
    const started = player.perform(strike({
      anim: 'cross', hitAt: RELEASE_AT, duration: THROW_DURATION, face, gap: () => 0, stepSpeed: 0, onHit: () => this.release(aim),
    }));
    if (!started) return false;
    this.sinceThrow = 0;
    this.arena.chain.break();
    return true;
  }

  /** E: picks up knives lying within reach; true when it took any. */
  pickUp(): boolean {
    return this.collect(knife.pickupReach) > 0;
  }

  reset(): void {
    this.kit.reset();
    this.projectiles.clear();
    this.pickups.clear();
    this.motion.clear();
    this.sinceThrow = Infinity;
  }

  /** An arrow passing close to the player is heard once. */
  private whoosh(): void {
    const p = this.arena.player.position;
    for (const f of this.projectiles.active) {
      if (f.kind !== 'arrow' || f.heard || f.position.distanceTo(p) > WHOOSH_RANGE) continue;
      f.heard = true;
      events.emit('arrowNear', { at: { x: f.position.x, y: f.position.y, z: f.position.z } });
    }
  }

  private collect(reach: number): number {
    const taken = this.pickups.collect(this.arena.player.position, reach, this.kit);
    if (taken > 0) events.emit('knifePickup', { at: chest(this.arena.player.position), count: this.kit.count });
    return taken;
  }

  /** Smoothed ground velocity of everyone a knife can hit, for leading moving targets. */
  private trackMotion(dt: number): void {
    if (dt <= 0) return;
    const blend = Math.min(1, dt * VELOCITY_SMOOTHING);
    for (const v of this.setup.victims()) {
      const m = this.motion.get(v) ?? { last: v.position.clone(), velocity: new Vector3() };
      const dx = v.position.x - m.last.x;
      const dz = v.position.z - m.last.z;
      const jump = Math.hypot(dx, dz) / dt > MAX_TRACKED_SPEED;
      m.velocity.x += ((jump ? 0 : dx / dt) - m.velocity.x) * blend;
      m.velocity.z += ((jump ? 0 : dz / dt) - m.velocity.z) * blend;
      m.last.copy(v.position);
      this.motion.set(v, m);
    }
  }

  private victimTargets(): Target<Who>[] {
    if (this.projectiles.knivesInFlight === 0) return [];
    return this.setup.victims().map((v) => ({ who: v, position: v.position, radius: knife.hitRadius, height: knife.hitHeight }));
  }

  private playerTargets(): readonly Target<Who>[] {
    return this.arena.player.mode === 'dead' ? [] : [this.playerBody];
  }

  /** Soft-lock: the victim nearest the way he looks (hostile ones first), else straight along it. */
  private pickAim(): Aim {
    const { player } = this.arena;
    const facing = player.controlYaw;
    const eye = new Vector3(player.position.x, player.position.y + 1.4, player.position.z);
    const point = new Vector3();
    const visible = (v: Victim): boolean => this.ctx.collision.lineOfSight(eye, point.copy(v.position).setY(v.position.y + CHEST));
    const all = this.setup.victims().map((v) => ({ who: v, x: v.position.x, z: v.position.z }));
    const hostile = all.filter((c) => this.setup.kindOf(c.who) !== 'civilian');
    const target = pickThrowTarget(player.position, facing, hostile, visible)
      ?? pickThrowTarget(player.position, facing, all, visible);
    return { target, yaw: target ? this.arena.yawTo(target.position) : facing };
  }

  private release(aim: Aim): void {
    if (!this.kit.take()) return;
    const from = this.handPosition();
    const velocity = this.throwVelocity(from, aim);
    this.projectiles.launch('knife', from, velocity);
    events.emit('throw', { at: feet(from) });
  }

  private throwVelocity(from: Vector3, aim: Aim): Vector3 {
    const { target } = aim;
    if (target?.alive) {
      const mark = new Vector3(target.position.x, target.position.y + CHEST, target.position.z);
      const m = this.motion.get(target);
      const run = m?.velocity ?? new Vector3();
      const v = leadAim(from, mark, run, knife.speed, knife.gravity).velocity;
      return new Vector3(v.x, v.y, v.z);
    }
    const ahead = new Vector3(from.x + Math.sin(aim.yaw) * 20, from.y, from.z + Math.cos(aim.yaw) * 20);
    const v = aimVelocity(from, ahead, knife.speed, knife.gravity) ?? { x: 0, y: 0, z: knife.speed };
    return new Vector3(v.x, v.y, v.z);
  }

  private handPosition(): Vector3 {
    const { player } = this.arena;
    const hand = player.character.root.getObjectByName('hand_r');
    if (hand) return hand.getWorldPosition(new Vector3());
    return new Vector3(player.position.x, player.position.y + 1.3, player.position.z);
  }

  /** An arrow reached the player. Returns true when it stops there (hit or blocked), false when he rolled through it. */
  private arrowStrikes(flight: Flight): boolean {
    const direction = flight.velocity.clone().normalize();
    const outcome = this.blows.arrowHitsPlayer(direction, arrow.damage);
    const at = chest(this.arena.player.position);
    if (outcome === 'dodged') {
      if (!flight.passed) events.emit('arrowHit', { at, target: 'dodged' });
      return false;
    }
    events.emit('arrowHit', { at, target: outcome === 'hit' ? 'player' : 'blocked' });
    this.projectiles.dispose(flight);
    return true;
  }

  private arrowLands(flight: Flight, point: Vector3, surface: 'wall' | 'ground'): void {
    this.projectiles.stickArrow(flight, point);
    this.effects.burst('sparks', point, 5);
    events.emit('arrowHit', { at: { x: point.x, y: point.y, z: point.z }, target: surface });
  }

  /** A knife reached a victim: unaware ones die at once, wary ones are badly hurt; the knife falls at his feet. */
  private knifeStrikes(flight: Flight, victim: Victim, point: Vector3): boolean {
    const wary = this.arena.isCombatant(victim) && victim.aware;
    this.blows.playerStrike(victim, {
      weapon: 'khanjar', damage: wary ? knife.damage : KILL_DAMAGE, how: wary ? 'strike' : 'stealth', certain: true,
    });
    events.emit('knifeHit', {
      at: { x: point.x, y: point.y, z: point.z }, target: this.setup.kindOf(victim), lethal: !victim.alive,
    });
    this.projectiles.end(flight);
    flight.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
    flight.mesh.position.set(victim.position.x + (Math.random() - 0.5) * 0.5, victim.position.y + 0.03, victim.position.z + (Math.random() - 0.5) * 0.5);
    this.pickups.addKnife(flight.mesh);
    return true;
  }

  /** A knife hit the world: it sticks in a wall (or falls to the foot of a high one) or lies on the ground. */
  private knifeLands(flight: Flight, point: Vector3, surface: 'wall' | 'ground'): void {
    this.projectiles.end(flight);
    const ground = this.ctx.collision.groundAt(point.x, point.z, point.y);
    const high = point.y - this.arena.player.position.y > REACHABLE;
    if (surface === 'wall' && !high) {
      flight.mesh.position.copy(point).addScaledVector(flight.velocity.clone().normalize(), 0.06);
    } else {
      flight.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
      flight.mesh.position.set(point.x - flight.velocity.x * 0.02, Math.max(ground, 0) + 0.03, point.z - flight.velocity.z * 0.02);
    }
    events.emit('knifeHit', { at: { x: point.x, y: point.y, z: point.z }, target: surface, lethal: false });
    this.pickups.addKnife(flight.mesh);
  }
}
