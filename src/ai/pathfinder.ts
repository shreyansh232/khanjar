// Routes bodies that cannot see their way. One `Pathfinder` per world searches for one body at a time, a slice
// per frame, so a roused garrison never stalls a frame; each body's `PathFollower` caches its own path and asks
// again only when the goal moves, it stops making headway, or a door changes.
import type { CollisionWorld } from '../core/collision';
import { distanceXZ, type P2 } from './geometry';
import { NavGrid, type NavPoint } from './navGrid';
import { type Goal, LEVEL_TOLERANCE, type PathResult, PathSearch } from './pathSearch';

/** Cells expanded per frame. */
const SLICE = 2500;
/** A goal that has moved this far since the path was planned gets a new one, m. */
const REPLAN_DISTANCE = 1.5;
/** Less than `STALL_PROGRESS` m in `STALL_SECONDS` counts as stuck. */
const STALL_PROGRESS = 0.3;
const STALL_SECONDS = 0.7;
/** A body that holds still this long on a heading the planner had walked has found the two at odds, s. */
const BALK_SECONDS = 2;
/** A corner this close has been reached, m. */
const WAYPOINT_REACHED = 0.25;
/** And this close he is on it, m. */
const ON_THE_CORNER = 0.02;
/** Farther than this, do not bother checking for a clear straight line every frame, m. */
const SIGHTLINE = 40;

const finders = new WeakMap<CollisionWorld, Pathfinder>();

export function pathfinderFor(world: CollisionWorld): Pathfinder {
  let finder = finders.get(world);
  if (!finder) finders.set(world, (finder = new Pathfinder(world)));
  return finder;
}

export class Pathfinder {
  readonly grid: NavGrid;
  /** Times a body had to be set back on the grid. Stays 0 while planner and bodies agree; tests assert it. */
  balks = 0;
  private readonly queue = new Set<PathFollower>();
  private active: { follower: PathFollower; search: PathSearch; version: number } | null = null;

  constructor(world: CollisionWorld) {
    this.grid = new NavGrid(world);
  }

  request(follower: PathFollower): void {
    this.queue.add(follower);
  }

  /** Call once a frame. */
  tick(): void {
    this.grid.refresh();
    // A door changed under a half-finished search: start it again.
    if (this.active && this.active.version !== this.grid.version) {
      this.queue.add(this.active.follower);
      this.active = null;
    }
    this.active ??= this.next();
    if (!this.active) return;
    const result = this.active.search.run(SLICE);
    if (!result) return;
    this.active.follower.receive(this.grid, result);
    this.active = null;
  }

  private next(): Pathfinder['active'] {
    this.grid.trim();
    for (const follower of this.queue) {
      this.queue.delete(follower);
      const search = follower.search(this.grid);
      if (search) return { follower, search, version: this.grid.version };
    }
    return null;
  }
}

export class PathFollower {
  /** The goal cannot be walked to: the path ends as near as one can get. */
  unreachable = false;
  private points: NavPoint[] = [];
  /** The goal of the path held or being searched for; null while walking straight. */
  private planned: Goal | null = null;
  private version = -1;
  private answered = false;
  private partial = false;
  private stalledFor = 0;
  /** The last heading was one the planner had walked: a body that will not take it is stuck, not waiting. */
  private vouched = false;
  private balkedFor = 0;
  private readonly mark = { x: 0, z: 0 };

  /** `position` is the body's live position. */
  constructor(private readonly position: NavPoint) {}

  /** Where to head this frame on the way to `goal` (the goal itself when the way is clear), or null to wait. */
  steer(finder: Pathfinder, goal: Goal, dt: number): P2 | null {
    finder.grid.refresh();
    const stalled = this.stalled(dt);
    this.vouched = this.clear(finder.grid, goal);
    if (this.vouched) {
      this.reset();
      return goal;
    }
    if (!this.planned || stalled || this.version !== finder.grid.version || moved(this.planned, goal)) {
      this.planned = { x: goal.x, y: goal.y, z: goal.z };
      this.version = finder.grid.version;
      finder.request(this);
    }
    while (this.points.length && this.passed(finder.grid)) this.points.shift();
    if (this.points.length) {
      this.vouched = true;
      return this.points[0];
    }
    // The end of as far as one search could see: look again from here.
    if (this.partial) this.planned = null;
    // Making straight for someone on another floor, while the way is still being searched, takes him up the wrong stair.
    if (!this.answered) return level(this.position, goal) ? goal : null;
    if (!this.unreachable) return goal;
    // As near as he can get: standing here is not being stuck.
    this.stalledFor = 0;
    return null;
  }

  /**
   * The next corner is done with: he is near enough, and the leg after it is clear from where he stands. The
   * planner only vouched for that leg from the corner itself, so short of a clear one he walks right up to it.
   */
  private passed(grid: NavGrid): boolean {
    const [corner, after] = this.points;
    const gap = distanceXZ(this.position, corner);
    if (gap >= WAYPOINT_REACHED) return false;
    return gap < ON_THE_CORNER || !after || grid.walk(grid.settle(this.position), after.x, after.z) !== null;
  }

  /** Call after each step along `steer`'s heading; true once the body has refused a sound one for too long. */
  balked(held: boolean, dt: number): boolean {
    this.balkedFor = held && this.vouched ? this.balkedFor + dt : 0;
    if (this.balkedFor < BALK_SECONDS) return false;
    this.balkedFor = 0;
    this.reset();
    return true;
  }

  /** The search for the latest goal, or null when it is no longer wanted. */
  search(grid: NavGrid): PathSearch | null {
    if (!this.planned) return null;
    return new PathSearch(grid, grid.settle(this.position), this.planned);
  }

  receive(grid: NavGrid, result: PathResult): void {
    if (!this.planned) return;
    this.points = result.points;
    this.unreachable = !result.reached && !result.partial;
    this.partial = result.partial;
    this.answered = true;
    // The body kept walking while the search ran: skip corners already passed.
    const from = grid.settle(this.position);
    while (this.points.length > 1 && grid.walk(from, this.points[1].x, this.points[1].z) !== null) this.points.shift();
  }

  reset(): void {
    this.points = [];
    this.planned = null;
    this.answered = false;
    this.partial = false;
    this.unreachable = false;
  }

  private clear(grid: NavGrid, goal: Goal): boolean {
    if (distanceXZ(this.position, goal) > SIGHTLINE) return false;
    const end = grid.walk(grid.settle(this.position), goal.x, goal.z);
    return end !== null && level({ y: end }, goal);
  }

  private stalled(dt: number): boolean {
    this.stalledFor += dt;
    if (this.stalledFor < STALL_SECONDS) return false;
    this.stalledFor = 0;
    const progress = distanceXZ(this.position, this.mark);
    this.mark.x = this.position.x;
    this.mark.z = this.position.z;
    return progress < STALL_PROGRESS;
  }
}

/** Whether `goal` is on the floor at `y`; one with no floor asked is on any. */
function level({ y }: { y: number }, goal: Goal): boolean {
  return goal.y === undefined || Math.abs(y - goal.y) <= LEVEL_TOLERANCE;
}

function moved(from: Goal, to: Goal): boolean {
  return distanceXZ(from, to) > REPLAN_DISTANCE || Math.abs((from.y ?? 0) - (to.y ?? 0)) > LEVEL_TOLERANCE;
}
