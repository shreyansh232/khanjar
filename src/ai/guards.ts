// Guards: patrol their route, look for the player, chase and search. Once close to a hunted player
// they are "engaged" and the combat system steers them through the Combatant controls below.
import { Vector3 } from 'three';
import { Armory, type Grip } from '../combat/armory';
import type { ArrowShot, Combatant } from '../combat/combatant';
import { EnemyFighter } from '../combat/fighter';
import { SwingCut } from '../combat/swingCut';
import { type Archetype, RANGED } from '../combat/tuning';
import type { AnimName, GameContext, Landing, LongStep, Player, Span } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Archery } from './archery';
import { Body } from './body';
import { Volley } from './bowman';
import { REPORT_WITHIN_SECONDS, type Watchman } from './corpses';
import { chestHeight, detectionRate, inViewCone, sightRamp } from './detection';
import { headingTo, type P2, wrapAngle } from './geometry';
import { type BrainChange, GuardBrain, type GuardIntent, type GuardState, type Perception } from './guardBrain';
import { GuardDuty, type Post } from './guardDuty';
import type { Goal } from './pathSearch';
import { Posse } from './standoff';
import type { Trail } from './trail';

const EYE_HEIGHT = 1.6;
/** How long men search round a building for someone last seen up on it, or round a body, s. */
const SWEEP_SECONDS = 12;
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
  /** What he knows of the player while hunting him, or null. */
  readonly trail: Trail | null;
}

export interface PlayerSighting {
  player: Player;
  blended: boolean;
  /** False outside stalk/escape: guards keep walking but ignore the player. */
  watching: boolean;
  /** A scene is playing: whoever is hunting stands, clocks and all, until it is over. */
  scene?: boolean;
  /** Multiplies how fast suspicion fills (trespassers in the fort are read more sharply); 1 when absent. */
  rateScale?: number;
  /** He is where he must not be, or the mark is dead and every man looks for him: to nobody is he a passer-by. */
  suspect?: boolean;
  /** He passes for one of their own: nothing about him is worth a look, to any man not already hunting him. */
  passes?: boolean;
}

/** Optional extras: a post guard stands still facing `facing`; archers share a `volley`, hunters a `posse`. */
export interface GuardOptions {
  facing?: number;
  volley?: Volley;
  posse?: Posse;
  /** Carries the postern key (the havildar); `Guard.takeKey` lifts it. */
  keyHolder?: boolean;
  /** Of the watch in the public streets: whoever walks there is a passer-by to him until he has cause to hunt him. */
  ofTheStreet?: boolean;
  /** How he looks, when not as his archetype does. */
  figure?: 'captain';
}

/** Scratch points for the per-frame sight checks (each use finishes before the next begins). */
const EYE = new Vector3();
const TARGET_POINT = new Vector3();

function eyesOf(player: Player): Vector3 {
  return TARGET_POINT.copy(player.position).setY(player.position.y + EYE_HEIGHT);
}

export class Guard implements GuardView, Combatant, Watchman {
  readonly fighter: EnemyFighter;
  private readonly body: Body;
  private readonly armory: Armory;
  private readonly brain = new GuardBrain();
  private readonly duty: GuardDuty;
  /** Archers only: the bow and the aim. */
  readonly archery: Archery | null;
  /** The player is in sight this frame. */
  private sees = false;
  /** Seconds the player has been in continuous view (decays when out of it): suspicion builds slowly at first. */
  private sightTime = 0;
  private fighting = false;
  /** The frame's dt of a man in a fight whose body is still to be posed (see pose), s. */
  private unposed = 0;
  private readonly cut = new SwingCut();
  private holdsKey: boolean;
  /** Not at his post at all: out of the world until he is sent there (see game/warnedFort.ts). */
  private away = false;
  private readonly keyHolder: boolean;
  private readonly ofTheStreet: boolean;
  /** What the brain noticed this frame ('spotted' → shout, 'lostTrail'). */
  change: BrainChange = null;

  constructor(
    private readonly ctx: GameContext, points: readonly Vec2[], readonly id: number,
    readonly archetype: Archetype,
    /** Height the patrol walks at: 0 in the streets, the wall walk for rampart guards. */
    level = 0,
    options: GuardOptions = {},
  ) {
    this.body = new Body(ctx, options.figure ?? (archetype === 'regular' ? 'guard' : archetype), 20 + id);
    this.armory = new Armory(this.body.character.root);
    this.fighter = new EnemyFighter(archetype);
    this.duty = new GuardDuty(ctx.collision, this.body, {
      points, level, id, postFacing: options.facing ?? null,
      holdsWall: archetype === 'archer' && level > 0, posse: options.posse ?? new Posse(),
    });
    this.keyHolder = options.keyHolder ?? false;
    this.ofTheStreet = options.ofTheStreet ?? false;
    this.holdsKey = this.keyHolder;
    this.archery = archetype === 'archer'
      ? new Archery(ctx, this.body, id, options.volley ?? new Volley(), (point, height) => this.canSee(point, height)) : null;
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get facing(): number { return this.body.facing; }
  get state(): GuardState { return this.brain.state; }
  get detection(): number { return this.brain.meter; }
  get alive(): boolean { return this.body.alive && !this.away; }
  get aware(): boolean { return this.brain.state === 'alert'; }
  get idle(): boolean { return this.alive && this.brain.state === 'patrol'; }
  get engaged(): boolean { return this.fighting && this.body.alive; }
  get hasKey(): boolean { return this.holdsKey; }
  /** He is hunting and has the player in sight. */
  get seesHim(): boolean { return this.sees && this.alive && (this.brain.state === 'alert' || this.brain.state === 'search'); }
  /** Stood back from a player he cannot reach, with eyes on him: he can call the others. */
  get watchingAbove(): boolean { return this.alive && this.aware && this.sees && this.duty.standoff.quarry !== null; }

  get trail(): Trail | null {
    const { state, lastSeen, sinceSeen, knowsHim } = this.brain;
    if (!this.alive || !knowsHim || (state !== 'alert' && state !== 'search')) return null;
    return { at: lastSeen, age: sinceSeen, sighted: this.sees };
  }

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
    this.duty.lure(at, seconds);
  }

  /** Keeps him by one spot until told otherwise (null). */
  hold(post: Post | null): void { this.duty.post = post; }

  /** Stops on his round and turns to `to` for as long as it is given. */
  address(to: P2 | null): void { this.duty.addressed = to; }

  /** Walks over to a body he has made out. */
  investigate(body: Vector3): void {
    this.duty.lure(body, REPORT_WITHIN_SECONDS, body);
  }

  /** Hunts round `at` for whoever left a body there. */
  searchAround(at: Goal): void {
    this.brain.search(at, SWEEP_SECONDS);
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

  /** Sends him to his post, or takes him out of the world. */
  station(there: boolean): void {
    this.away = !there;
    this.setShown(there);
  }

  /** Runs one frame of perception and patrol/chase; engaged guards are moved by the combat system. */
  update(dt: number, sighting: PlayerSighting): void {
    this.change = null;
    if (this.away) return;
    if (!this.body.alive) {
      this.body.update(dt);
      return;
    }
    if (sighting.scene && this.brain.state !== 'patrol') return this.waitOut(dt);
    const before = this.brain.state;
    const { intent, change } = this.brain.step(dt, this.perceive(sighting, dt));
    this.change = change;
    if (before === 'search' && this.brain.state === 'patrol') this.duty.rejoin();
    const fought = this.fighting;
    this.fighting = this.shouldFight(sighting);
    if (fought && !this.fighting) this.fighter.standDown();
    this.body.priority = this.fighting || this.brain.state !== 'patrol';
    const archery = this.fighting || !this.archery ? 'idle' : this.archery.update(dt, sighting.player, this.hunting(sighting));
    if (!this.fighting && archery === 'idle') this.act(intent, dt);
    this.armory.show(this.grip());
    this.body.character.lookAt(this.idle ? null : eyesOf(sighting.player));
    if (this.fighting) {
      this.unposed = dt;
      return;
    }
    this.body.update(dt);
    if (archery !== 'shooting') this.archery?.carry();
  }

  /**
   * Poses a man in a fight, after the combat has moved him. Posed before, his planted feet would be drawn a frame's
   * travel off their spots, and drift when that changed.
   */
  pose(): void {
    if (this.unposed === 0) return;
    this.cut.turn(this.body.character, this.unposed);
    this.body.update(this.unposed);
    this.unposed = 0;
    this.archery?.carry();
  }

  /** A scene takes no time from a hunt: blade and bow down, he stands, and his clocks stand with him. */
  private waitOut(dt: number): void {
    this.fighting = false;
    this.sees = false;
    this.fighter.standDown();
    this.archery?.lower();
    this.armory.show(this.grip());
    this.body.animate('idle');
    this.body.update(dt);
    this.archery?.carry();
  }

  reset(): void {
    this.brain.reset();
    this.fighter.reset();
    this.fighting = false;
    this.unposed = 0;
    this.duty.reset();
    this.archery?.reset();
    this.holdsKey = this.keyHolder;
    this.sightTime = 0;
    this.sees = false;
    this.armory.show(this.grip());
    this.setShown(true);
  }

  moveToward(goal: Goal, speed: number, dt: number, watch?: P2): boolean {
    return this.body.navigate(this.ctx.collision, goal, speed, dt, watch);
  }

  flinch(push: P2, force: number, on?: Landing, met?: Vector3): void {
    this.body.character.flinch(push, force, on, met);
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

  nudge(dx: number, dz: number): void {
    this.body.nudge(dx, dz);
  }

  part(on: Landing, left: boolean): Vector3 {
    return this.body.character.part(on, left);
  }

  bladeSpan(): Span | null {
    return this.body.character.bladeSpan();
  }

  cutFor(left: number, at?: Vector3): void {
    this.cut.due(left, at);
  }

  lunge(step: LongStep): void {
    this.body.character.lunge(step);
  }

  gather(left: number, of: number, into: AnimName): void {
    this.body.character.gather(left, of, into);
  }

  setShown(shown: boolean): void {
    this.body.character.root.visible = shown && !this.away;
    this.archery?.gear.setShown(shown && !this.away);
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

  /** Hunting a live player the guard is allowed to watch. */
  private hunting({ player, watching }: PlayerSighting): boolean {
    return watching && this.brain.state === 'alert' && player.mode !== 'dead';
  }

  /** Archers hold a bow until a blade is needed; the rest draw the talwar once hunting. */
  private grip(): Grip {
    if (this.archery) return this.fighting ? 'talwar' : 'none';
    return this.brain.state === 'alert' || this.brain.state === 'search' ? 'talwar' : 'spear';
  }

  private perceive({ player, blended, watching, rateScale, suspect, passes }: PlayerSighting, dt: number): Perception {
    const playerPos = { x: player.position.x, y: player.position.y, z: player.position.z };
    const eye = EYE.copy(this.position);
    eye.y += EYE_HEIGHT;
    const chest = TARGET_POINT.copy(player.position);
    chest.y += chestHeight(player.gait);
    const hunting = this.brain.state === 'alert' || this.brain.state === 'search';
    const visible = watching && !(passes && !hunting) && inViewCone(this.position, this.facing, playerPos)
      && this.ctx.collision.lineOfSight(eye, chest);
    const passerBy = this.ofTheStreet && !suspect && !hunting;
    const rate = visible
      ? detectionRate({ distance: eye.distanceTo(chest), gait: player.gait, mode: player.mode, onRoof: player.onRoof, blended, passerBy })
        * (rateScale ?? 1) * sightRamp(this.sightTime, eye.distanceTo(chest))
      : 0;
    this.sightTime = visible ? this.sightTime + dt : Math.max(0, this.sightTime - dt * 2);
    this.sees = rate > 0;
    return { rate, playerPos, searchSeconds: this.duty.standoff.quarry ? SWEEP_SECONDS : undefined };
  }

  private act(intent: GuardIntent, dt: number): void {
    switch (intent.kind) {
      case 'patrol':
        this.duty.patrol(dt);
        break;
      case 'watch':
        this.body.animate('idle');
        this.body.turnTo(headingTo(this.position, intent.at), dt);
        break;
      case 'chase':
        this.duty.chase(intent.at, dt);
        break;
      case 'search':
        this.duty.search(intent.at, dt);
        break;
    }
  }
}
