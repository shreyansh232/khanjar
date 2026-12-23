// Rai Mukund, the mark: strolls his loop through the bazaar, pausing at stalls,
// and bolts for the edge of the block if he sees a chase.
import { Vector3 } from 'three';
import type { Character, GameContext, Player } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Body } from './body';
import { Flight } from './flee';
import { distanceXZ, type P2 } from './geometry';
import type { Guard } from './guards';
import { RouteCursor } from './path';

const STROLL_SPEED = 1.1;
const FLEE_SPEED = 3.8;
const PAUSE_SECONDS = 3;
/** How far he notices a chase. */
const ALARM_RANGE = 15;
const EYE_HEIGHT = 1.6;

/** Read-only snapshot for the HUD and e2e tests. */
export interface TargetView {
  readonly position: Vector3;
  readonly alive: boolean;
  readonly fleeing: boolean;
  /** His body in the scene, for cutscene framing (read only). */
  readonly character: Character;
  /** After a cutscene borrowed his body: back to what he was doing. */
  resume(): void;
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

  /** `loop` is his rounds; `refuge` the places he runs to when he sees a fight; he pauses at `pauseAt` waypoints. */
  constructor(
    private readonly ctx: GameContext, private readonly loop: readonly Vec2[], refuge: readonly Vec2[],
    private readonly pauseAt: ReadonlySet<number>,
  ) {
    this.route = new RouteCursor(loop, 'loop');
    this.flight = new Flight(refuge);
    this.body = new Body(ctx, 'target', 0);
    this.body.priority = true;
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get alive(): boolean { return this.body.alive; }
  get fleeing(): boolean { return this.flight.goal !== null; }
  get character(): Character { return this.body.character; }

  /** Struck down: plays the death and stays where he fell. */
  kill(): void {
    this.body.kill();
  }

  resume(): void {
    if (this.body.alive) this.body.animate(this.pause > 0 ? 'idle' : 'walk', false, true);
  }

  update(dt: number, guards: readonly Guard[], player: Player): void {
    if (this.body.alive) {
      const wasFleeing = this.flight.goal !== null;
      this.flight.update(dt, this.fleeArrived, this.seesChase(guards, player), player.position);
      const goal = this.flight.goal;
      if (goal) this.flee(goal, dt);
      else if (wasFleeing || this.returning) this.returnToRoute(dt);
      else this.stroll(dt);
    }
    this.body.update(dt);
  }

  reset(): void {
    this.flight.reset();
    this.fleeArrived = false;
    this.returning = false;
    this.pause = 0;
    this.route.reset();
    const [x, z] = this.loop[0];
    this.body.place(x, z, Math.PI);
    this.route.next();
  }

  private stroll(dt: number): void {
    if (this.pause > 0) {
      this.pause -= dt;
      this.body.animate('idle');
      return;
    }
    this.body.animate('walk');
    if (!this.body.stepAlongRoute(this.route.point, STROLL_SPEED, dt)) return;
    if (this.pauseAt.has(this.route.index)) this.pause = PAUSE_SECONDS;
    this.route.next();
  }

  private flee(goal: P2, dt: number): void {
    this.fleeArrived = this.body.navigate(this.ctx.collision, goal, FLEE_SPEED, dt);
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
