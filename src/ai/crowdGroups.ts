// People who keep together: strollers behind an unseen leader who walks a path, and rings who stand and talk. A group
// goes on existing without bodies, so a quarter nobody is looking at costs almost nothing (districtFolk.ts lends them).
import { STEP_HEIGHT } from '../core/collision';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';
import type { Body } from './body';
import { CROWD_TUNING, type ChatterPlan, type ClusterPlan } from './crowdPlan';
import { distanceXZ, headingTo, type P2 } from './geometry';
import { RouteCursor, stepToward } from './path';
import { between, seededRandom } from './random';

/** Extra speed members use to catch up with their slot beside the leader, m/s. */
const CATCH_UP_SPEED = 1;
/** Back from fleeing, civilians farther than this from their place walk back around obstacles. */
const RETURN_DISTANCE = 1.5;
/** Pace of someone returning to a ring, and of drifting back after a nudge, m/s. */
const RETURN_SPEED = 1.4;
const DRIFT_SPEED = 0.8;

/** Who is running, from where, for how much longer, and which way he is trying; past the last way he cowers. */
export interface Flight {
  from: P2;
  left: number;
  way: number;
}

/** Shared by every group in the crowd. */
export type Flights = Map<Body, Flight>;

export interface CrowdGroup {
  /** Where the group is now, whether or not anyone is standing there. */
  readonly spot: P2;
  readonly size: number;
  readonly bodies: readonly Body[];
  /** Puts these bodies in the group's places; an empty list leaves the places unfilled. */
  fill(bodies: readonly Body[]): void;
  update(dt: number): void;
  reset(): void;
}

/** A few people walking together. */
export class Strollers implements CrowdGroup {
  bodies: readonly Body[] = [];
  private readonly route: RouteCursor;
  private readonly rand: () => number;
  private leader: P2 = { x: 0, z: 0 };
  private heading = 0;
  private pause = 0;
  private untilPause = 0;

  constructor(private readonly ctx: GameContext, points: readonly Vec2[], private readonly plan: ClusterPlan, private readonly flights: Flights) {
    this.route = new RouteCursor(points, 'pingpong', plan.startIndex, plan.direction);
    this.rand = seededRandom(plan.members[0].seed);
    this.reset();
  }

  get spot(): P2 {
    return this.leader;
  }

  get size(): number {
    return this.plan.members.length;
  }

  fill(bodies: readonly Body[]): void {
    this.bodies = bodies;
    this.takePlaces();
  }

  reset(): void {
    this.route.reset();
    this.leader = this.route.point;
    this.route.next();
    this.heading = headingTo(this.leader, this.route.point);
    this.pause = 0;
    this.untilPause = between(this.rand, ...CROWD_TUNING.pauseEvery);
    this.takePlaces();
  }

  update(dt: number): void {
    const walking = this.advanceLeader(dt);
    this.bodies.forEach((body, i) => {
      if (!body.alive || this.flights.has(body)) return;
      const slot = this.slot(i);
      const speed = this.plan.speed + CATCH_UP_SPEED;
      if (distanceXZ(body.position, slot) > RETURN_DISTANCE) {
        body.navigate(this.ctx.collision, slot, speed, dt);
        body.animate('walk');
        return;
      }
      const next = stepToward(body.position, slot, speed * dt);
      body.position.x = next.x;
      body.position.z = next.z;
      body.turnTo(this.heading, dt);
      body.animate(walking ? 'walk' : 'idle');
    });
  }

  private takePlaces(): void {
    this.bodies.forEach((body, i) => {
      const slot = this.slot(i);
      body.place(slot.x, slot.z, this.heading);
    });
  }

  /** Moves the leader along the path or waits out a pause; true while walking. */
  private advanceLeader(dt: number): boolean {
    if (this.pause > 0) {
      this.pause -= dt;
      return false;
    }
    this.untilPause -= dt;
    if (this.untilPause <= 0) {
      this.pause = between(this.rand, ...CROWD_TUNING.pauseFor);
      this.untilPause = between(this.rand, ...CROWD_TUNING.pauseEvery);
    }
    const next = stepToward(this.leader, this.route.point, this.plan.speed * dt);
    this.leader = { x: next.x, z: next.z };
    if (next.arrived) {
      this.route.next();
      this.heading = headingTo(this.leader, this.route.point);
    }
    return true;
  }

  private slot(i: number): P2 {
    const { side, ahead } = this.plan.members[i];
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    return { x: this.leader.x + cos * side + sin * ahead, z: this.leader.z - sin * side + cos * ahead };
  }
}

/** People standing in a ring; whoever `speaks` tells the others something. */
export class Ring implements CrowdGroup {
  bodies: readonly Body[] = [];
  readonly spot: P2;

  constructor(
    private readonly ctx: GameContext, private readonly places: readonly ChatterPlan[], private readonly flights: Flights, private readonly speaks = false,
  ) {
    this.spot = {
      x: places.reduce((sum, p) => sum + p.x, 0) / places.length,
      z: places.reduce((sum, p) => sum + p.z, 0) / places.length,
    };
  }

  get size(): number {
    return this.places.length;
  }

  fill(bodies: readonly Body[]): void {
    this.bodies = bodies;
    this.reset();
  }

  reset(): void {
    this.bodies.forEach((body, i) => {
      const { x, z, facing } = this.places[i];
      body.place(x, z, facing, this.floorAt(this.places[i]));
    });
  }

  /** Below the street there is only the river, and a bather stands as deep in it as he likes. */
  private floorAt({ x, z, level = 0 }: ChatterPlan): number {
    return level > 0 ? this.ctx.collision.groundAt(x, z, level + STEP_HEIGHT) : level;
  }

  /** Each drifts back to their place after being jostled, and walks back after fleeing. */
  update(dt: number): void {
    this.bodies.forEach((body, i) => {
      if (!body.alive || this.flights.has(body)) return;
      const place = this.places[i];
      const y = this.floorAt(place);
      // Under or over his place he is not at it: stepping straight there would take him through what it stands on.
      if (distanceXZ(body.position, place) > RETURN_DISTANCE || Math.abs(body.position.y - y) > STEP_HEIGHT) {
        body.navigate(this.ctx.collision, { x: place.x, y, z: place.z }, RETURN_SPEED, dt);
        body.animate('walk');
        return;
      }
      const next = stepToward(body.position, place, DRIFT_SPEED * dt);
      body.position.x = next.x;
      body.position.z = next.z;
      body.turnTo(place.facing, dt);
      body.animate(this.speaks && i === 0 ? 'talk' : 'idle');
    });
  }
}
