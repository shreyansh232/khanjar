// Rai Mukund, the mark: strolls his loop through the bazaar, pausing at stalls,
// and bolts for the edge of the block if he sees a chase.
import { Vector3 } from 'three';
import type { GameContext, Player } from '../core/types';
import { TARGET_ROUTE, type Vec2 } from '../world/layout';
import { Body } from './body';
import { distanceXZ, p2, type P2 } from './geometry';
import type { Guard } from './guards';
import { RouteCursor } from './path';

const STROLL_SPEED = 1.1;
const FLEE_SPEED = 3.8;
const PAUSE_SECONDS = 3;
/** Route waypoints where he stops to haggle. */
const PAUSE_AT = new Set([1, 3, 6]);
/** How far he notices a chase. */
const ALARM_RANGE = 15;
const EYE_HEIGHT = 1.6;
/** Street ends he runs to, picking the one farthest from the player. */
const FLEE_POINTS: readonly Vec2[] = [[0, 39], [0, -39], [-28, 0], [28, 0]];

/** Read-only snapshot for the HUD and e2e tests. */
export interface TargetView {
  readonly position: Vector3;
  readonly alive: boolean;
  readonly fleeing: boolean;
}

export class Target implements TargetView {
  private readonly body: Body;
  private readonly route = new RouteCursor(TARGET_ROUTE, 'loop');
  private pause = 0;
  private fleeGoal: P2 | null = null;
  private living = true;

  constructor(private readonly ctx: GameContext) {
    this.body = new Body(ctx, 'target', 0);
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get alive(): boolean { return this.living; }
  get fleeing(): boolean { return this.fleeGoal !== null; }

  /** Struck down: plays the death and stays where he fell. */
  kill(): void {
    this.living = false;
    this.body.animate('die', true);
  }

  update(dt: number, guards: readonly Guard[], player: Player): void {
    if (this.living) {
      if (!this.fleeGoal && this.seesChase(guards, player)) this.fleeGoal = farthestFrom(player.position);
      if (this.fleeGoal) this.flee(this.fleeGoal, dt);
      else this.stroll(dt);
    }
    this.body.update(dt);
  }

  reset(): void {
    this.living = true;
    this.fleeGoal = null;
    this.pause = 0;
    this.route.reset();
    const [x, z] = TARGET_ROUTE[0];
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
    if (PAUSE_AT.has(this.route.index)) this.pause = PAUSE_SECONDS;
    this.route.next();
  }

  private flee(goal: P2, dt: number): void {
    const arrived = this.body.navigate(this.ctx.collision, goal, FLEE_SPEED, dt);
    this.body.animate(arrived ? 'idle' : 'run');
  }

  /** An alerted guard, or the player being hunted, in plain view nearby. */
  private seesChase(guards: readonly Guard[], player: Player): boolean {
    const hunting = guards.filter((g) => g.state === 'alert');
    if (hunting.length === 0) return false;
    return hunting.some((g) => this.canSee(g.position)) || this.canSee(player.position);
  }

  private canSee(point: Vector3): boolean {
    if (distanceXZ(this.position, point) > ALARM_RANGE) return false;
    const eye = this.position.clone().setY(this.position.y + EYE_HEIGHT);
    return this.ctx.collision.lineOfSight(eye, point.clone().setY(point.y + EYE_HEIGHT));
  }
}

function farthestFrom(pos: Vector3): P2 {
  const points = FLEE_POINTS.map(p2);
  return points.reduce((best, p) => (distanceXZ(p, pos) > distanceXZ(best, pos) ? p : best));
}
