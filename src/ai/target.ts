// Rai Mukund, the mark, and the man who wears his coat: strolls his round (or sits at his one place), pausing where he
// has business, and bolts for a refuge if he sees a chase. Someone standing in his way gets a look, then he steps round.
import { Vector3 } from 'three';
import type { AnimName, Character, GameContext, Player } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Body } from './body';
import { Flight } from './flee';
import { distanceXZ, headingTo, type P2 } from './geometry';
import type { Guard } from './guards';
import { RouteCursor } from './path';
import { BODY_SPACE, type Fixed, keepApart, PLAYER_SPACE, type Shovable } from './separation';

const STROLL_SPEED = 1.1;
/** He has business, and steps out for it, m/s. */
const ERRAND_SPEED = 1.5;
const FLEE_SPEED = 3.8;
const PAUSE_SECONDS = 3;
/** How far he notices a chase. */
const ALARM_RANGE = 15;
const EYE_HEIGHT = 1.6;
/** Someone this close on the way to his next waypoint is in it, m; he looks at him this long first, s. */
const IN_WAY = 1.3;
const LOOK_SECONDS = 1.5;
/** This near his one place, he is at it, m. */
const AT_REST = 0.4;

/** Business off his round: he goes to `to`, stays there `stay` seconds as `pose`, facing `facing`, and comes back. */
export interface Errand { readonly to: Vec2; readonly stay: number; readonly facing: number; readonly pose: AnimName }

/** Read-only snapshot for the HUD and e2e tests. */
export interface TargetView {
  readonly position: Vector3;
  readonly alive: boolean;
  readonly fleeing: boolean;
  /** He has come to his desk (before the contract has got that far he is not to be found). */
  readonly present: boolean;
  /** His body in the scene, for cutscene framing (read only). */
  readonly character: Character;
  /** After a cutscene borrowed his body: back to what he was doing. */
  resume(): void;
  /** A scene laid him down with his feet pointing this way: he stays so. */
  lieFacing(yaw: number): void;
}

export class Target implements TargetView {
  private readonly body: Body;
  private readonly route: RouteCursor;
  private pause = 0;
  private readonly eye = new Vector3();
  private readonly look = new Vector3();
  private readonly flight: Flight;
  private fleeArrived = false;
  /** Calmed down away from his route: walks back along the streets before strolling again. */
  private returning = false;
  /** Seconds spent so far looking at whoever is in the way. */
  private balked = 0;
  private readonly shoved: Shovable;
  private here = true;
  /** He has one place and keeps it, in place of a round. */
  private readonly keeps: boolean;
  private errand: Errand | null = null;
  /** Seconds he has still to stay there, once there; and whether he is there. */
  private staying = 0;
  private there = false;
  /** Somebody has hold of him: he goes nowhere. */
  private held = false;

  /**
   * `loop` is his rounds, or the one place he keeps, facing `rest`; `refuge` the places he runs to when he sees a fight;
   * he pauses at `pauseAt` waypoints.
   */
  constructor(
    private readonly ctx: GameContext, private readonly loop: readonly Vec2[], refuge: readonly Vec2[],
    private readonly pauseAt: ReadonlySet<number>, private readonly rest = Math.PI,
  ) {
    this.keeps = loop.length === 1;
    // A route has two ends: a man who keeps one place goes from it to itself.
    this.route = new RouteCursor(this.keeps ? [loop[0], loop[0]] : loop, 'loop');
    this.flight = new Flight(refuge);
    this.body = new Body(ctx, 'target', 0);
    this.body.priority = true;
    this.shoved = { position: this.body.position, nudge: (dx, dz) => this.body.nudge(dx, dz) };
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get alive(): boolean { return this.body.alive; }
  get fleeing(): boolean { return this.flight.goal !== null; }
  /** He has come where he was sent and is staying there. */
  get arrived(): boolean { return this.there; }
  /** At the one place he keeps, about nothing else. */
  get atRest(): boolean {
    return this.keeps && !this.fleeing && !this.errand && this.alive
      && distanceXZ(this.position, this.route.point) < AT_REST;
  }
  get character(): Character { return this.body.character; }
  get present(): boolean { return this.here; }
  set present(here: boolean) {
    if (here === this.here) return;
    this.here = here;
    this.body.character.root.visible = here;
  }

  /** Struck down: plays the death and stays where he fell. */
  kill(): void {
    this.body.kill();
  }

  /** Taken hold of (he stands as he is), or let go. */
  hold(held: boolean): void {
    this.held = held;
    if (held) this.body.animate('idle');
  }

  send(errand: Errand): void {
    this.errand = errand;
    this.staying = errand.stay;
    this.there = false;
  }

  /** Stood where he is put, as a checkpoint left him. */
  put(x: number, z: number, facing: number): void {
    this.body.place(x, z, facing);
  }

  flinch(push: { x: number; z: number }, force: number): void {
    this.body.flinch(push, force);
  }

  lieFacing(yaw: number): void {
    this.body.facing = yaw;
    this.character.root.rotation.y = yaw;
  }

  resume(): void {
    if (this.body.alive) this.body.animate(this.pause > 0 ? 'idle' : 'walk', false, true);
  }

  update(dt: number, guards: readonly Guard[], player: Player): void {
    if (!this.present) return;
    if (this.body.alive && !this.held) {
      const wasFleeing = this.flight.goal !== null;
      this.flight.update(dt, this.fleeArrived, this.seesChase(guards, player), player.position);
      const goal = this.flight.goal;
      const others: Fixed[] = [
        { position: player.position, space: PLAYER_SPACE },
        ...guards.filter((g) => g.alive).map((g) => ({ position: g.position, space: BODY_SPACE })),
      ];
      if (goal) this.abandon(goal, dt, others);
      else if (this.errand) this.run(this.errand, dt);
      else if (wasFleeing || this.returning) this.returnToRoute(dt);
      else this.stroll(dt, others);
      keepApart([this.shoved], others, dt);
    }
    this.body.update(dt);
  }

  reset(): void {
    this.flight.reset();
    this.fleeArrived = false;
    this.returning = false;
    this.pause = 0;
    this.balked = 0;
    this.errand = null;
    this.there = this.held = false;
    this.route.reset();
    const [x, z] = this.loop[0];
    this.body.place(x, z, this.rest);
    this.route.next();
  }

  /** A fright ends whatever he was about. */
  private abandon(goal: P2, dt: number, others: readonly Fixed[]): void {
    this.errand = null;
    this.there = false;
    this.flee(goal, dt, others);
  }

  private run({ to: [x, z], facing, pose }: Errand, dt: number): void {
    if (!this.there) {
      this.body.animate('walk');
      this.there = this.body.navigate(this.ctx.collision, { x, y: 0, z }, ERRAND_SPEED, dt);
      return;
    }
    this.body.animate(pose);
    this.body.turnTo(facing, dt);
    this.staying -= dt;
    if (this.staying > 0) return;
    this.errand = null;
    this.there = false;
    this.returning = true;
  }

  private stroll(dt: number, others: readonly Fixed[]): void {
    if (this.pause > 0) {
      this.pause -= dt;
      this.body.animate('idle');
      return;
    }
    const waypoint = this.route.point;
    if (this.keeps && distanceXZ(this.position, waypoint) < AT_REST) {
      this.body.animate('idle');
      this.body.turnTo(this.rest, dt);
      return;
    }
    const blocker = this.inWay(waypoint, others);
    this.balked = blocker ? this.balked + dt : 0;
    if (blocker && this.balked < LOOK_SECONDS) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.position, blocker.position), dt);
      return;
    }
    this.body.animate('walk');
    const there = this.body.navigate(this.ctx.collision, { ...waypoint, y: 0 }, STROLL_SPEED, dt);
    // Someone standing on the waypoint itself: near enough will do.
    if (!there && !(blocker && distanceXZ(this.position, waypoint) < IN_WAY)) return;
    if (this.pauseAt.has(this.route.index)) this.pause = PAUSE_SECONDS;
    this.route.next();
  }

  /** Whoever stands close by between him and `waypoint`. */
  private inWay(waypoint: P2, others: readonly Fixed[]): Fixed | undefined {
    const { x, z } = this.position;
    return others.find(({ position: p }) => distanceXZ(this.position, p) < IN_WAY
      && (p.x - x) * (waypoint.x - x) + (p.z - z) * (waypoint.z - z) > 0);
  }

  private flee(goal: P2, dt: number, others: readonly Fixed[]): void {
    // Someone standing on the spot itself: near enough will do, or he would run against him for good.
    const taken = distanceXZ(this.position, goal) < IN_WAY && this.inWay(goal, others) !== undefined;
    this.fleeArrived = taken || this.body.navigate(this.ctx.collision, { ...goal, y: 0 }, FLEE_SPEED, dt);
    this.body.animate(this.fleeArrived ? 'idle' : 'run');
  }

  private returnToRoute(dt: number): void {
    this.fleeArrived = false;
    this.body.animate('walk');
    this.returning = !this.body.navigate(this.ctx.collision, this.route.point, STROLL_SPEED, dt);
  }

  /** An alerted guard, or the player being hunted, in plain view nearby. */
  private seesChase(guards: readonly Guard[], player: Player): boolean {
    if (!guards.some((g) => g.state === 'alert')) return false;
    return guards.some((g) => g.state === 'alert' && this.canSee(g.position)) || this.canSee(player.position);
  }

  private canSee(point: Vector3): boolean {
    if (distanceXZ(this.position, point) > ALARM_RANGE) return false;
    this.eye.copy(this.position).y += EYE_HEIGHT;
    this.look.copy(point).y += EYE_HEIGHT;
    return this.ctx.collision.lineOfSight(this.eye, this.look);
  }
}
