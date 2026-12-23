// What a guard does with his legs outside a fight: walks his round or holds his post, answers a commotion,
// runs the player down, stands off from one he cannot reach, and searches. Perception and weapons are the
// guard's own (guards.ts).
import type { CollisionWorld } from '../core/collision';
import type { Vec2 } from '../world/layout';
import type { Body } from './body';
import { closestOnRoute, headingTo, type P2 } from './geometry';
import { GUARD_TUNING } from './guardBrain';
import type { NavPoint } from './navGrid';
import { RouteCursor } from './path';
import { pathfinderFor } from './pathfinder';
import type { Goal } from './pathSearch';
import { Posse, Standoff, sweepSpot } from './standoff';

const WALK_SPEED = 1.4;
const SEARCH_SPEED = 2.2;
const LOOK_AROUND_RATE = 1.4;
/** How long a hunter looks about at one spot of a sweep before moving on, s. */
const SWEEP_LOOK_SECONDS = 1.5;
/** Each hunter makes for his own spot this far round the goal, so a group does not arrive as one man. */
const OWN_SPOT = 1.1;

export interface Beat {
  readonly points: readonly Vec2[];
  /** Height the round is walked at: 0 in the streets, the wall walk for rampart guards. */
  readonly level: number;
  /** A post guard stands still, facing this way. */
  readonly postFacing: number | null;
  /** Posted on a wall or roof with a bow: he hunts from it and never leaves it. */
  readonly holdsWall: boolean;
  readonly id: number;
  /** Shares vantage points among hunters. */
  readonly posse: Posse;
}

export class GuardDuty {
  /** Set while the player is somewhere this guard cannot walk to. */
  readonly standoff: Standoff;
  private readonly route: RouteCursor;
  private lookTime = 0;
  /** Drawn away from his round (prisoners breaking out): where, and for how long yet. */
  private lureAt: Goal | null = null;
  private lureLeft = 0;
  private sweeping: NavPoint | null = null;
  private leg = 0;

  constructor(private readonly collision: CollisionWorld, private readonly body: Body, private readonly beat: Beat) {
    this.route = new RouteCursor(beat.points, 'pingpong');
    this.standoff = new Standoff(beat.posse);
  }

  /** Back to the start of the round. */
  reset(): void {
    const { points, level, postFacing } = this.beat;
    this.route.reset();
    this.lureAt = null;
    this.standoff.lift();
    this.sweeping = null;
    this.leg = 0;
    const [x, z] = points[0];
    const [nx, nz] = points[1];
    this.body.place(x, z, postFacing ?? Math.atan2(nx - x, nz - z), level);
    this.route.next();
  }

  /** Draws an unaware guard to `at` for `seconds`; an alerted one ignores it. */
  lure(at: Goal, seconds: number): void {
    this.lureAt = at;
    this.lureLeft = seconds;
  }

  /** After a search he may be far from his round; heads for the nearest waypoint. */
  rejoin(): void {
    this.route.rejoinAt(this.route.nearestIndex(this.body.position));
  }

  patrol(dt: number): void {
    this.lookTime = 0;
    this.standoff.lift();
    if (this.lured(dt)) return;
    const { postFacing } = this.beat;
    const there = this.walk({ ...this.route.point, y: this.beat.level }, WALK_SPEED, dt);
    if (postFacing === null) {
      if (there) this.route.next();
      this.body.animate('walk');
    } else if (there) {
      this.body.animate('idle');
      this.body.turnTo(postFacing, dt);
    } else {
      this.body.animate('walk');
    }
  }

  /** Runs for where the player was last seen. */
  chase(at: Goal, dt: number): void {
    if (this.beat.holdsWall) return this.manWall(at, GUARD_TUNING.chaseSpeed, dt);
    if (this.standoff.holds(at, this.body.position)) return this.watchFrom(at, dt);
    this.standoff.lift();
    const arrived = this.walk(this.ownSpot(at), GUARD_TUNING.chaseSpeed, dt);
    this.body.animate(arrived ? 'guard' : 'run');
    if (this.body.unreachable) this.standoff.begin(this.ground, at, this.body.position);
  }

  /** Looks for a lost player where he was last seen, or round the building he was on. */
  search(at: Goal, dt: number): void {
    if (this.beat.holdsWall) return this.manWall(at, SEARCH_SPEED, dt);
    if (this.standoff.quarry) return this.sweep(at, dt);
    if (this.walk(this.ownSpot(at), SEARCH_SPEED, dt)) this.lookAbout(dt);
    else this.body.animate('walk');
  }

  private get ground() {
    return { collision: this.collision, grid: pathfinderFor(this.collision).grid };
  }

  private walk(goal: Goal, speed: number, dt: number): boolean {
    return this.body.navigate(this.collision, goal, speed, dt);
  }

  private lured(dt: number): boolean {
    if (!this.lureAt) return false;
    this.lureLeft -= dt;
    if (this.lureLeft <= 0) {
      this.lureAt = null;
      return false;
    }
    if (this.walk(this.ownSpot(this.lureAt), WALK_SPEED, dt)) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.body.position, { x: this.lureAt.x - 4, z: this.lureAt.z }), dt);
    } else {
      this.body.animate('walk');
    }
    return true;
  }

  /** `at`, offset to this guard's own side of it when nothing stands between the two. */
  private ownSpot(at: Goal): Goal {
    const y = at.y ?? this.beat.level;
    const angle = this.beat.id * 2.4;
    const spot = { x: at.x + Math.sin(angle) * OWN_SPOT, y, z: at.z + Math.cos(angle) * OWN_SPOT };
    return this.ground.grid.walk({ x: at.x, y, z: at.z }, spot.x, spot.z) === null ? at : spot;
  }

  private watchFrom(at: Goal, dt: number): void {
    this.standoff.update(dt, this.ground, at, this.body.position);
    const { spot } = this.standoff;
    if (spot && !this.walk(spot, GUARD_TUNING.chaseSpeed, dt)) {
      this.body.animate('run');
      return;
    }
    this.body.animate('guard');
    this.body.turnTo(headingTo(this.body.position, at), dt);
  }

  private sweep(around: Goal, dt: number): void {
    this.sweeping ??= sweepSpot(this.ground.grid, around, this.body.position.y, this.beat.id, this.leg);
    if (this.sweeping && !this.walk(this.sweeping, SEARCH_SPEED, dt) && !this.body.unreachable) {
      this.body.animate('walk');
      this.lookTime = 0;
      return;
    }
    this.lookAbout(dt);
    if (this.lookTime < SWEEP_LOOK_SECONDS) return;
    this.lookTime = 0;
    this.sweeping = null;
    this.leg++;
  }

  private lookAbout(dt: number): void {
    this.lookTime += dt;
    this.body.animate('idle');
    this.body.turnTo(this.body.facing + LOOK_AROUND_RATE * dt * Math.sign(Math.sin(this.lookTime)), dt);
  }

  /** Moves along his own walk to the point nearest `at` and faces that way. */
  private manWall(at: P2, speed: number, dt: number): void {
    const goal = { ...closestOnRoute(this.beat.points, at), y: this.beat.level };
    if (this.walk(goal, speed, dt)) {
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.body.position, at), dt);
    } else {
      this.body.animate('run');
    }
  }
}
