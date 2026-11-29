// The bazaar crowd: clusters of civilians strolling the crowd paths with idle
// pauses, plus chatting groups standing by the stalls.
import { Vector3 } from 'three';
import type { GameContext } from '../core/types';
import { CROWD_PATHS } from '../world/layout';
import { Body } from './body';
import { CROWD_TUNING, planChatters, planClusters, separate, type ChatterPlan, type ClusterPlan } from './crowdPlan';
import { headingTo, type P2 } from './geometry';
import { between, seededRandom } from './random';
import { RouteCursor, stepToward } from './path';

const CROWD_SEED = 1656;
/** Extra speed members use to catch up with their slot beside the leader, m/s. */
const CATCH_UP_SPEED = 1;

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

  constructor(ctx: GameContext, private readonly plan: ClusterPlan) {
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
      if (!m.body.alive) continue;
      const slot = this.slotOf(m);
      const next = stepToward(m.body.position, slot, (this.plan.speed + CATCH_UP_SPEED) * dt);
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
  constructor(ctx: GameContext, private readonly plan: ChatterPlan) {
    this.body = new Body(ctx, 'civilian', plan.seed);
    this.reset();
  }

  reset(): void {
    this.body.place(this.plan.x, this.plan.z, this.plan.facing);
  }

  /** Drifts back to its spot after being jostled. */
  update(dt: number): void {
    if (!this.body.alive) return;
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

  constructor(ctx: GameContext) {
    this.clusters = planClusters(CROWD_SEED).map((plan) => new Cluster(ctx, plan));
    this.chatters = planChatters(CROWD_SEED).map((plan) => new Chatter(ctx, plan));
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

  /** `obstacles` (player, guards, target) push civilians aside without being pushed. */
  update(dt: number, obstacles: readonly P2[]): void {
    for (const cluster of this.clusters) cluster.update(dt);
    for (const chatter of this.chatters) chatter.update(dt);
    separate(this.positions, obstacles, CROWD_TUNING.personalSpace);
    for (const body of this.bodies) body.update(dt);
  }

  reset(): void {
    for (const cluster of this.clusters) cluster.reset();
    for (const chatter of this.chatters) chatter.reset();
  }
}
