// Guards: patrol their route, look for the player, chase and search. Once close to a hunted player
// they are "engaged" and the combat system steers them through the Combatant controls below.
import { Vector3 } from 'three';
import { Armory, type Grip } from '../combat/armory';
import type { ArrowShot, Combatant } from '../combat/combatant';
import { EnemyFighter } from '../combat/fighter';
import { type Archetype, RANGED } from '../combat/tuning';
import type { AnimName, GameContext, Player } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Archery } from './archery';
import { Body } from './body';
import { Volley } from './bowman';
import { detectionRate, inViewCone } from './detection';
import { closestOnRoute, headingTo, type P2, wrapAngle } from './geometry';
import { type BrainChange, GUARD_TUNING, GuardBrain, type GuardIntent, type GuardState, type Perception } from './guardBrain';
import { RouteCursor } from './path';
import type { Goal } from './pathSearch';

const WALK_SPEED = 1.4;
const SEARCH_SPEED = 2.2;
const EYE_HEIGHT = 1.6;
const PLAYER_CHEST = 1.2;
const LOOK_AROUND_RATE = 1.4;
/** A hunting guard engages within this distance (and about the same height), and breaks off beyond `DISENGAGE`. */
const ENGAGE = 8;
const DISENGAGE = 12;
const ENGAGE_HEIGHT = 1.2;
/** Archers melee only at arm's length (they would rather shoot) and break off a little beyond it. */
const ARCHER_DISENGAGE = RANGED.archer.meleeRange + 2;

/** Read-only snapshot for the HUD and e2e tests. */
export interface GuardView {
  readonly position: Vector3;
  readonly facing: number;
  readonly state: GuardState;
  readonly detection: number;
  readonly alive: boolean;
  readonly archetype: Archetype;
  readonly engaged: boolean;
  readonly fighter: EnemyFighter;
}

export interface PlayerSighting {
  player: Player;
  blended: boolean;
  /** False outside stalk/escape: guards keep walking but ignore the player. */
  watching: boolean;
  /** Multiplies how fast suspicion fills (trespassers in the fort are read more sharply); 1 when absent. */
  rateScale?: number;
}

/** Optional extras: a post guard stands still facing `facing`; archers share a `volley`. */
export interface GuardOptions {
  facing?: number;
  volley?: Volley;
  /** Carries the postern key (the havildar); `Guard.takeKey` lifts it. */
  keyHolder?: boolean;
}

/** First sight builds suspicion slowly: a share `SIGHT_RAMP.start` of the rate, rising to all of it over `seconds`. */
const SIGHT_RAMP = { start: 0.3, seconds: 2.5, closeInside: 3.5 };

/** Multiplier on suspicion after `seen` seconds in view at `distance` (close up there is no grace). */
export function sightRamp(seen: number, distance: number): number {
  if (distance <= SIGHT_RAMP.closeInside) return 1;
  return SIGHT_RAMP.start + (1 - SIGHT_RAMP.start) * Math.min(1, seen / SIGHT_RAMP.seconds);
}

/** Scratch points for the per-frame sight checks (each use finishes before the next begins). */
const EYE = new Vector3();
const TARGET_POINT = new Vector3();

export class Guard implements GuardView, Combatant {
  readonly fighter: EnemyFighter;
  private readonly body: Body;
  private readonly armory: Armory;
  private readonly brain = new GuardBrain();
  private readonly route: RouteCursor;
  /** Archers only: the bow and the aim. */
  readonly archery: Archery | null;
  private readonly postFacing: number | null;
  private lookTime = 0;
  /** Seconds the player has been in continuous view (decays when out of it): suspicion builds slowly at first. */
  private sightTime = 0;
  private fighting = false;
  private holdsKey: boolean;
  private readonly keyHolder: boolean;
  /** Drawn away from his route (prisoners breaking out): where, and for how long yet. */
  private lureAt: Goal | null = null;
  private lureLeft = 0;
  /** What the brain noticed this frame ('spotted' → shout, 'lostTrail'). */
  change: BrainChange = null;

  constructor(
    private readonly ctx: GameContext, private readonly points: readonly Vec2[], readonly id: number,
    readonly archetype: Archetype,
    /** Height the patrol walks at: 0 in the streets, the wall walk for rampart guards. */
    private readonly level = 0,
    options: GuardOptions = {},
  ) {
    this.body = new Body(ctx, archetype === 'regular' ? 'guard' : archetype, 20 + id);
    this.armory = new Armory(this.body.character.root);
    this.fighter = new EnemyFighter(archetype);
    this.route = new RouteCursor(points, 'pingpong');
    this.postFacing = options.facing ?? null;
    this.keyHolder = options.keyHolder ?? false;
    this.holdsKey = this.keyHolder;
    this.archery = archetype === 'archer'
      ? new Archery(ctx, this.body, id, options.volley ?? new Volley(), (point, height) => this.canSee(point, height)) : null;
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get facing(): number { return this.body.facing; }
  get state(): GuardState { return this.brain.state; }
  get detection(): number { return this.brain.meter; }
  get alive(): boolean { return this.body.alive; }
  get aware(): boolean { return this.brain.state === 'alert'; }
  get engaged(): boolean { return this.fighting && this.body.alive; }
  get hasKey(): boolean { return this.holdsKey; }

  /** Lifts the key (true once); a dead or living holder alike. */
  takeKey(): boolean {
    const had = this.holdsKey;
    this.holdsKey = false;
    return had;
  }

  /** True when `from` is behind the guard (outside his rear-facing 120° arc is ahead): out of his sight. */
  isBehind(from: P2): boolean {
    const toward = Math.atan2(from.x - this.position.x, from.z - this.position.z);
    return Math.abs(wrapAngle(toward - this.facing)) > (Math.PI * 2) / 3;
  }

  /** Draws an unaware guard to `at` for `seconds` (a commotion); an alerted one ignores it. */
  lure(at: Goal, seconds: number): void {
    this.lureAt = at;
    this.lureLeft = seconds;
  }

  get drawing(): boolean { return this.archery?.drawing ?? false; }

  takeShot(): ArrowShot | null {
    return this.archery?.takeShot() ?? null;
  }

  kill(fall: AnimName = 'die'): void {
    this.brain.reset();
    this.fighter.kill();
    this.fighting = false;
    this.archery?.fall();
    this.body.kill(fall);
  }

  /** Sends the guard after `at` immediately (a shout, a body). */
  alert(at: P2): void {
    this.brain.alert(at);
  }

  provoke(at: P2): void {
    this.brain.alert(at);
    this.fighting = true;
  }

  /** True if the guard has a clear line from its eyes to `point` (feet position). */
  canSee(point: Vector3, height: number): boolean {
    EYE.copy(this.position).y += EYE_HEIGHT;
    TARGET_POINT.copy(point).y += height;
    return this.ctx.collision.lineOfSight(EYE, TARGET_POINT);
  }

  /** Runs one frame of perception and patrol/chase; engaged guards are moved by the combat system. */
  update(dt: number, sighting: PlayerSighting): void {
    this.change = null;
    this.body.fall(this.ctx.collision, dt);
    if (!this.body.alive) {
      this.body.update(dt);
      return;
    }
    const before = this.brain.state;
    const { intent, change } = this.brain.step(dt, this.perceive(sighting, dt));
    this.change = change;
    if (before === 'search' && this.brain.state === 'patrol') this.rejoinRoute();
    this.fighting = this.shouldFight(sighting);
    this.body.priority = this.fighting || this.brain.state !== 'patrol';
    const archery = this.fighting || !this.archery ? 'idle' : this.archery.update(dt, sighting.player, this.hunting(sighting));
    if (!this.fighting && archery === 'idle' && !this.lured(intent.kind, dt)) this.act(intent, dt);
    this.armory.show(this.grip());
    this.body.update(dt);
    if (archery !== 'shooting') this.archery?.carry();
  }

  reset(): void {
    this.brain.reset();
    this.fighter.reset();
    this.route.reset();
    this.fighting = false;
    const [x, z] = this.points[0];
    const [nx, nz] = this.points[1];
    this.body.place(x, z, this.postFacing ?? Math.atan2(nx - x, nz - z), this.level);
    this.route.next();
    this.archery?.reset();
    this.holdsKey = this.keyHolder;
    this.lureAt = null;
    this.sightTime = 0;
    this.armory.show(this.grip());
    this.setShown(true);
  }

  moveToward(goal: Goal, speed: number, dt: number): boolean {
    return this.body.navigate(this.ctx.collision, goal, speed, dt);
  }

  faceToward(point: P2, dt: number): void {
    this.body.turnTo(headingTo(this.position, point), dt);
  }

  animate(name: AnimName, opts: { once?: boolean; restart?: boolean } = {}): void {
    this.body.animate(name, opts.once ?? false, opts.restart ?? false);
  }

  push(dx: number, dz: number): void {
    this.body.push(this.ctx.collision, dx, dz);
  }

  setShown(shown: boolean): void {
    this.body.character.root.visible = shown;
    this.archery?.gear.setShown(shown);
  }

  swordHand(): Vector3 {
    const hand = this.body.character.root.getObjectByName('hand_r');
    return hand ? hand.getWorldPosition(new Vector3()) : this.position.clone().setY(this.position.y + 1.2);
  }

  /** Hunting, the player within reach on the same level: fight. Hysteresis keeps a fight from flickering. */
  private shouldFight({ player, watching }: PlayerSighting): boolean {
    if (!watching || player.mode === 'dead' || this.brain.state !== 'alert') return false;
    if (Math.abs(player.position.y - this.position.y) > ENGAGE_HEIGHT) return false;
    const distance = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    if (this.archery) return distance <= (this.fighting ? ARCHER_DISENGAGE : RANGED.archer.meleeRange);
    return distance <= (this.fighting ? DISENGAGE : ENGAGE);
  }

  /** A calm guard goes to look at a commotion instead of walking his route; true while he does. */
  private lured(kind: GuardIntent['kind'], dt: number): boolean {
    if (!this.lureAt || kind !== 'patrol') return false;
    this.lureLeft -= dt;
    if (this.lureLeft <= 0) {
      this.lureAt = null;
      return false;
    }
    if (this.body.navigate(this.ctx.collision, this.lureAt, WALK_SPEED, dt)) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.position, { x: this.lureAt.x - 4, z: this.lureAt.z }), dt);
    } else {
      this.body.animate('walk');
    }
    return true;
  }

  /** An archer posted on a wall or roof hunts from it: he never leaves it for the ground. */
  private get holdsWall(): boolean {
    return this.archery !== null && this.level > 0;
  }

  /** Moves along his own walk to the point nearest `at` and faces that way. */
  private manWall(at: P2, speed: number, dt: number): void {
    const goal = { ...closestOnRoute(this.points, at), y: this.level };
    if (this.body.navigate(this.ctx.collision, goal, speed, dt)) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.position, at), dt);
    } else {
      this.body.animate('run');
    }
  }

  /** Hunting a live player the guard is allowed to watch. */
  private hunting({ player, watching }: PlayerSighting): boolean {
    return watching && this.brain.state === 'alert' && player.mode !== 'dead';
  }

  /** Archers hold a bow until a blade is needed; the rest draw the talwar once hunting. */
  private grip(): Grip {
    if (this.archery) return this.fighting ? 'talwar' : 'none';
    return this.brain.state === 'alert' || this.brain.state === 'search' ? 'talwar' : 'spear';
  }

  private perceive({ player, blended, watching, rateScale }: PlayerSighting, dt: number): Perception {
    const playerPos = { x: player.position.x, y: player.position.y, z: player.position.z };
    const eye = EYE.copy(this.position);
    eye.y += EYE_HEIGHT;
    const chest = TARGET_POINT.copy(player.position);
    chest.y += PLAYER_CHEST;
    const visible = watching && inViewCone(this.position, this.facing, playerPos)
      && this.ctx.collision.lineOfSight(eye, chest);
    const rate = visible
      ? detectionRate({ distance: eye.distanceTo(chest), gait: player.gait, mode: player.mode, onRoof: player.onRoof, blended })
        * (rateScale ?? 1) * sightRamp(this.sightTime, eye.distanceTo(chest))
      : 0;
    this.sightTime = visible ? this.sightTime + dt : Math.max(0, this.sightTime - dt * 2);
    return { rate, playerPos };
  }

  private act(intent: GuardIntent, dt: number): void {
    const { collision } = this.ctx;
    switch (intent.kind) {
      case 'patrol':
        this.patrol(dt);
        break;
      case 'watch':
        this.body.animate('idle');
        this.body.turnTo(Math.atan2(intent.at.x - this.position.x, intent.at.z - this.position.z), dt);
        break;
      case 'chase': {
        if (this.holdsWall) return this.manWall(intent.at, GUARD_TUNING.chaseSpeed, dt);
        const arrived = this.body.navigate(collision, intent.at, GUARD_TUNING.chaseSpeed, dt);
        this.body.animate(arrived ? 'guard' : 'run');
        break;
      }
      case 'search':
        if (this.holdsWall) return this.manWall(intent.at, SEARCH_SPEED, dt);
        this.search(intent.at, dt);
        break;
    }
  }

  private patrol(dt: number): void {
    this.lookTime = 0;
    if (this.postFacing !== null) {
      this.holdPost(dt);
      return;
    }
    if (this.body.navigate(this.ctx.collision, this.waypoint, WALK_SPEED, dt)) this.route.next();
    this.body.animate('walk');
  }

  /** A post guard returns to his spot, then stands watching the way he faces. */
  private holdPost(dt: number): void {
    if (this.body.navigate(this.ctx.collision, this.waypoint, WALK_SPEED, dt)) {
      this.body.animate('idle');
      this.body.turnTo(this.postFacing ?? 0, dt);
    } else {
      this.body.animate('walk');
    }
  }

  /** The next point of the route, on the floor it is walked at. */
  private get waypoint(): Goal {
    return { ...this.route.point, y: this.level };
  }

  /** After a search the guard may be far from its route; head for the nearest waypoint. */
  private rejoinRoute(): void {
    this.route.rejoinAt(this.route.nearestIndex(this.position));
  }

  private search(at: P2, dt: number): void {
    if (!this.body.navigate(this.ctx.collision, at, SEARCH_SPEED, dt)) {
      this.body.animate('walk');
      return;
    }
    this.lookTime += dt;
    this.body.animate('idle');
    this.body.turnTo(this.body.facing + LOOK_AROUND_RATE * dt * Math.sign(Math.sin(this.lookTime)), dt);
  }
}
