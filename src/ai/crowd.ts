// The bazaar crowd: clusters of civilians strolling the crowd paths with idle
// pauses, plus chatting groups standing by the stalls. Fights and bodies send them running.
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { GameContext } from '../core/types';
import { CROWD_PATHS } from '../world/layout';
import { Body } from './body';
import { CROWD_TUNING, planChatters, planClusters, separate, type ChatterPlan, type ClusterPlan } from './crowdPlan';
import { distanceXZ, headingTo, type P2 } from './geometry';
import { between, seededRandom } from './random';
import { RouteCursor, stepToward } from './path';
import { ScareLog } from './scares';

const CROWD_SEED = 1656;
/** Extra speed members use to catch up with their slot beside the leader, m/s. */
const CATCH_UP_SPEED = 1;
/** Panic: how long civilians run from a scare, how fast, and how far they look ahead to steer. */
const FLEE_SECONDS = 5;
const FLEE_SPEED = 3.6;
const FLEE_LOOKAHEAD = 4;
/** A runner covering less than this share of his stride is up against something. */
const HELD = 0.3;
/** The ways he tries then, as turns from straight away: along it one way, then the other, never back toward the trouble. */
const WAYS = [0, Math.PI / 2, -Math.PI / 2];
/** Back from fleeing, civilians farther than this from their place walk back around obstacles. */
const RETURN_DISTANCE = 1.5;

/** Who is running, from where, for how much longer, and which of the WAYS he is on; past the last of them he cowers. */
interface Flight {
  from: P2;
  left: number;
  way: number;
}

/** Shared by every group in the crowd. */
type Flights = Map<Body, Flight>;

interface Member {
  body: Body;
  side: number;
  ahead: number;
}

/** A few people walking together; the leader is an invisible point on the path. */
class Cluster {
  readonly members: Member[];
  private readonly route: RouteCursor;
  private leader: P2 = { x: 0, z: 0 };
  private heading = 0;
  private pause = 0;
  private untilPause = 0;
  private readonly rand: () => number;

  constructor(private readonly ctx: GameContext, private readonly plan: ClusterPlan, private readonly flights: Flights) {
    this.route = new RouteCursor(CROWD_PATHS[plan.path], 'pingpong', plan.startIndex, plan.direction);
    this.members = plan.members.map((m) => ({ body: new Body(ctx, 'civilian', m.seed), side: m.side, ahead: m.ahead }));
    this.rand = seededRandom(plan.members[0].seed);
    this.reset();
  }

  reset(): void {
    this.route.reset();
    this.leader = this.route.point;
    this.route.next();
    this.heading = headingTo(this.leader, this.route.point);
    this.pause = 0;
    this.untilPause = between(this.rand, ...CROWD_TUNING.pauseEvery);
    for (const m of this.members) {
      const slot = this.slotOf(m);
      m.body.place(slot.x, slot.z, this.heading);
    }
  }

  update(dt: number): void {
    const walking = this.advanceLeader(dt);
    for (const m of this.members) {
      if (!m.body.alive || this.flights.has(m.body)) continue;
      const slot = this.slotOf(m);
      const speed = this.plan.speed + CATCH_UP_SPEED;
      if (distanceXZ(m.body.position, slot) > RETURN_DISTANCE) {
        m.body.navigate(this.ctx.collision, slot, speed, dt);
        m.body.animate('walk');
        continue;
      }
      const next = stepToward(m.body.position, slot, speed * dt);
      m.body.position.x = next.x;
      m.body.position.z = next.z;
      m.body.turnTo(this.heading, dt);
      m.body.animate(walking ? 'walk' : 'idle');
    }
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

  private slotOf(m: Member): P2 {
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    return { x: this.leader.x + cos * m.side + sin * m.ahead, z: this.leader.z - sin * m.side + cos * m.ahead };
  }
}

class Chatter {
  readonly body: Body;
  constructor(private readonly ctx: GameContext, private readonly plan: ChatterPlan, private readonly flights: Flights) {
    this.body = new Body(ctx, 'civilian', plan.seed);
    this.reset();
  }

  reset(): void {
    this.body.place(this.plan.x, this.plan.z, this.plan.facing);
  }

  /** Drifts back to its spot after being jostled (walks back after fleeing). */
  update(dt: number): void {
    if (!this.body.alive || this.flights.has(this.body)) return;
    if (distanceXZ(this.body.position, this.plan) > RETURN_DISTANCE) {
      this.body.navigate(this.ctx.collision, this.plan, 1.4, dt);
      this.body.animate('walk');
      return;
    }
    const next = stepToward(this.body.position, this.plan, 0.8 * dt);
    this.body.position.x = next.x;
    this.body.position.z = next.z;
    this.body.turnTo(this.plan.facing, dt);
    this.body.animate('idle');
  }
}

export class Crowd {
  private readonly clusters: Cluster[];
  private readonly chatters: Chatter[];
  private readonly bodies: Body[];
  private readonly flights: Flights = new Map();
  private readonly scares = new ScareLog();

  constructor(private readonly ctx: GameContext) {
    this.clusters = planClusters(CROWD_SEED).map((plan) => new Cluster(ctx, plan, this.flights));
    this.chatters = planChatters(CROWD_SEED).map((plan) => new Chatter(ctx, plan, this.flights));
    this.bodies = [...this.clusters.flatMap((c) => c.members.map((m) => m.body)), ...this.chatters.map((c) => c.body)];
  }

  /** Feet positions of every living civilian (live references). */
  get positions(): readonly Vector3[] {
    return this.living.map((b) => b.position);
  }

  /** Civilians still standing — the ones the player can strike. */
  get living(): readonly Body[] {
    return this.bodies.filter((b) => b.alive);
  }

  /** Civilians within `radius` of `at` run from it. Only the start of a commotion draws an outcry, from the nearest of them. */
  panic(at: P2, radius: number): void {
    let nearest: Body | null = null;
    for (const body of this.living) {
      const distance = distanceXZ(body.position, at);
      if (distance > radius) continue;
      if (!nearest || distance < distanceXZ(nearest.position, at)) nearest = body;
      // Every alarm sends him straight away again: the trouble moves, and what blocked him may not now.
      this.flights.set(body, { from: { x: at.x, z: at.z }, left: FLEE_SECONDS, way: 0 });
    }
    if (!nearest || !this.scares.startles(at)) return;
    const p = nearest.position;
    events.emit('civilianScream', { at: { x: p.x, y: p.y + 1.6, z: p.z } });
  }

  /** How many civilians are running from a scare (for tests and the HUD). */
  get fleeing(): number {
    return this.flights.size;
  }

  /** `obstacles` (player, guards, target) push civilians aside without being pushed. */
  update(dt: number, obstacles: readonly P2[]): void {
    this.scares.tick(dt);
    this.flee(dt);
    for (const cluster of this.clusters) cluster.update(dt);
    for (const chatter of this.chatters) chatter.update(dt);
    separate(this.positions, obstacles, CROWD_TUNING.personalSpace);
    for (const body of this.bodies) body.update(dt);
  }

  reset(): void {
    this.flights.clear();
    this.scares.clear();
    for (const cluster of this.clusters) cluster.reset();
    for (const chatter of this.chatters) chatter.reset();
  }

  private flee(dt: number): void {
    for (const [body, flight] of this.flights) {
      flight.left -= dt;
      if (flight.left <= 0 || !body.alive) {
        this.flights.delete(body);
        continue;
      }
      if (flight.way < WAYS.length) this.run(body, flight, dt);
      else this.cower(body, flight, dt);
    }
  }

  private run(body: Body, flight: Flight, dt: number): void {
    const { x, z } = body.position;
    const before = distanceXZ(body.position, flight.from);
    const heading = Math.atan2(x - flight.from.x, z - flight.from.z) + WAYS[flight.way];
    body.dash(this.ctx.collision, { x: x + Math.sin(heading) * FLEE_LOOKAHEAD, z: z + Math.cos(heading) * FLEE_LOOKAHEAD }, FLEE_SPEED, dt);
    // Sliding along a wall must not carry him back toward what he flees.
    if (distanceXZ(body.position, flight.from) < before) body.position.set(x, body.position.y, z);
    if (distanceXZ(body.position, { x, z }) < FLEE_SPEED * dt * HELD) flight.way++;
    else body.animate('run');
  }

  /** Nowhere left to go but back: down against whatever stopped him, watching the trouble. */
  private cower(body: Body, flight: Flight, dt: number): void {
    body.turnTo(headingTo(body.position, flight.from), dt);
    body.animate('kneel');
  }
}
