// Guards: patrol their route, look for the player, chase, catch and search.
import { Vector3 } from 'three';
import type { GameContext, Player } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Body } from './body';
import { detectionRate, inViewCone } from './detection';
import type { P2 } from './geometry';
import { GuardBrain, type GuardIntent, type GuardState, type Perception } from './guardBrain';
import { RouteCursor } from './path';

const WALK_SPEED = 1.4;
const SEARCH_SPEED = 2.2;
const CHASE_SPEED = 4.6;
const EYE_HEIGHT = 1.6;
const PLAYER_CHEST = 1.2;
const LOOK_AROUND_RATE = 1.4;

/** Read-only snapshot for the HUD and e2e tests. */
export interface GuardView {
  readonly position: Vector3;
  readonly facing: number;
  readonly state: GuardState;
  readonly detection: number;
  readonly alive: boolean;
}

export interface PlayerSighting {
  player: Player;
  blended: boolean;
  /** False outside stalk/escape: guards keep walking but ignore the player. */
  watching: boolean;
}

export class Guard implements GuardView {
  private readonly body: Body;
  private readonly brain = new GuardBrain();
  private readonly route: RouteCursor;
  private lookTime = 0;

  constructor(private readonly ctx: GameContext, private readonly points: readonly Vec2[], seed: number) {
    this.body = new Body(ctx, 'guard', seed);
    this.route = new RouteCursor(points, 'pingpong');
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get facing(): number { return this.body.facing; }
  get state(): GuardState { return this.brain.state; }
  get detection(): number { return this.brain.meter; }
  get alive(): boolean { return this.body.alive; }

  /** Struck down: stops watching and stays where he fell. */
  kill(): void {
    this.brain.reset();
    this.body.kill();
  }

  /** Sends the guard after `at` immediately. */
  alert(at: P2): void {
    this.brain.alert(at);
  }

  /** True if the guard has a clear line from its eyes to `point` (feet position). */
  canSee(point: Vector3, height: number): boolean {
    const eye = this.position.clone().setY(this.position.y + EYE_HEIGHT);
    return this.ctx.collision.lineOfSight(eye, point.clone().setY(point.y + height));
  }

  /** Runs one frame; returns true when this guard catches the player. */
  update(dt: number, sighting: PlayerSighting): boolean {
    if (!this.body.alive) {
      this.body.update(dt);
      return false;
    }
    const before = this.brain.state;
    const { intent, caught } = this.brain.step(dt, this.perceive(sighting));
    if (before === 'search' && this.brain.state === 'patrol') this.rejoinRoute();
    this.act(intent, dt);
    this.body.update(dt);
    return caught && sighting.watching;
  }

  reset(): void {
    this.brain.reset();
    this.route.reset();
    const [x, z] = this.points[0];
    const [nx, nz] = this.points[1];
    this.body.place(x, z, Math.atan2(nx - x, nz - z));
    this.route.next();
  }

  private perceive({ player, blended, watching }: PlayerSighting): Perception {
    const playerPos = { x: player.position.x, z: player.position.z };
    const eye = this.position.clone().setY(this.position.y + EYE_HEIGHT);
    const chest = player.position.clone().setY(player.position.y + PLAYER_CHEST);
    const playerDistance = this.position.distanceTo(player.position);
    const visible = watching && inViewCone(this.position, this.facing, playerPos)
      && this.ctx.collision.lineOfSight(eye, chest);
    const rate = visible
      ? detectionRate({ distance: eye.distanceTo(chest), gait: player.gait, mode: player.mode, onRoof: player.onRoof, blended })
      : 0;
    return { rate, playerPos, playerDistance };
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
        const arrived = this.body.navigate(collision, intent.at, CHASE_SPEED, dt);
        this.body.animate(arrived ? 'idle' : 'run');
        break;
      }
      case 'search':
        this.search(intent.at, dt);
        break;
    }
  }

  private patrol(dt: number): void {
    this.lookTime = 0;
    if (this.body.navigate(this.ctx.collision, this.route.point, WALK_SPEED, dt)) this.route.next();
    this.body.animate('walk');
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
