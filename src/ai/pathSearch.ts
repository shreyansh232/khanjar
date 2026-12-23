// A* over the nav grid, resumable so one long search is spread across frames, then string-pulled into the few
// corners worth walking to. An unreachable goal yields the path to the closest point that can be reached.
import { STEP_HEIGHT } from '../core/collision';
import type { P2 } from './geometry';
import { CELL, type NavGrid, type NavNode, type NavPoint } from './navGrid';

/** A goal on the ground plane; `y` picks the floor when storeys are stacked. */
export type Goal = P2 & { y?: number };

export interface PathResult {
  /** Corners to walk through, ending at (or as near as possible to) the goal. */
  points: NavPoint[];
  reached: boolean;
  /** The budget ran out on the way: walk `points`, then plan again from there. */
  partial: boolean;
}

/** A search gives up after this many cells (about 60 m of ground in every direction). */
export const MAX_NODES = 60_000;
/** A search that ran out has still got somewhere if it ends this much nearer than it began, m. */
const WORTHWHILE = 3;
/** How far a goal inside something is moved to find floor, in cells: enough to get out of the thickest wall. */
const GOAL_RINGS = 8;
/** A cell this close to the goal, on its level, has arrived. */
const ARRIVE = 0.5;
export const LEVEL_TOLERANCE = 1.2;
/** Favours heading for the goal over proving the path shortest. */
const GREED = 1.2;
/** Longest straight leg after smoothing, m: keeps each clearance walk short. */
const MAX_LEG = 10;

export class PathSearch {
  private readonly open = new Heap();
  private readonly cost = new Map<NavNode, number>();
  private readonly parent = new Map<NavNode, NavNode>();
  private readonly closed = new Set<NavNode>();
  private closest: NavNode | null = null;
  private closestGap = Infinity;
  private readonly startGap: number;
  /** The spot searched for: the goal, or the nearest place to stand when the goal is inside something. */
  private readonly target: Goal;

  constructor(private readonly grid: NavGrid, private readonly from: NavPoint, goal: Goal, private readonly budget = MAX_NODES) {
    this.target = standable(grid, goal, from.y);
    this.startGap = this.gap(from);
    for (const node of grid.near(from, true)) this.reach(node, null, Math.hypot(node.x - from.x, node.z - from.z));
  }

  /** Expands up to `slice` cells; null while there is more to do. */
  run(slice: number): PathResult | null {
    for (let i = 0; i < slice; i++) {
      const node = this.open.pop();
      if (!node) return this.result(this.closest, false);
      if (this.closed.size >= this.budget) return this.result(this.closest, false, this.closestGap < this.startGap - WORTHWHILE);
      if (this.closed.has(node)) continue;
      this.closed.add(node);
      if (this.arrives(node)) return this.result(node, true);
      const base = this.cost.get(node) ?? 0;
      for (const next of this.grid.links(node)) {
        if (this.closed.has(next)) continue;
        const cost = base + (next.ix !== node.ix && next.iz !== node.iz ? Math.SQRT2 * CELL : CELL);
        if (cost < (this.cost.get(next) ?? Infinity)) this.reach(next, node, cost);
      }
    }
    return null;
  }

  private reach(node: NavNode, via: NavNode | null, cost: number): void {
    this.cost.set(node, cost);
    if (via) this.parent.set(node, via);
    const gap = this.gap(node);
    if (gap < this.closestGap) {
      this.closestGap = gap;
      this.closest = node;
    }
    this.open.push(node, cost + gap * GREED);
  }

  /** Estimated walk left: octile distance on the ground plus a share of the climb. */
  private gap(node: NavPoint): number {
    const dx = Math.abs(node.x - this.target.x);
    const dz = Math.abs(node.z - this.target.z);
    const climb = this.target.y === undefined ? 0 : Math.abs(node.y - this.target.y);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz) + climb * 0.5;
  }

  private arrives(node: NavNode): boolean {
    const { x, y, z } = this.target;
    return Math.hypot(node.x - x, node.z - z) <= ARRIVE && (y === undefined || Math.abs(node.y - y) <= LEVEL_TOLERANCE);
  }

  private result(end: NavNode | null, reached: boolean, partial = false): PathResult {
    const nodes: NavNode[] = [];
    for (let n = end; n; n = this.parent.get(n) ?? null) nodes.push(n);
    return { points: pull(this.grid, this.from, nodes.reverse()), reached, partial };
  }
}

/**
 * `goal`, or the nearest floor to it when a body cannot stand exactly there. A goal inside something that names no
 * height means the walker's own: left open, the closest place to it is as often as not on top of the thing.
 */
function standable(grid: NavGrid, goal: Goal, own: number): Goal {
  const { x, z } = goal;
  const y = goal.y ?? own;
  if (grid.step(x, z, y) !== null) return goal;
  // No height asked and open ground under it: only a drop from where he stands, nothing in the way.
  if (goal.y === undefined && grid.step(x, z, 0) !== null) return goal;
  let best: NavNode | null = null;
  for (const node of grid.near({ x, y, z }, false, GOAL_RINGS)) {
    if (!best || Math.hypot(node.x - x, node.z - z) < Math.hypot(best.x - x, best.z - z)) best = node;
  }
  return best ?? { x, y, z };
}

/** String pull: walks on past every cell the body can reach in a straight line with room on both sides. */
function pull(grid: NavGrid, from: NavPoint, nodes: readonly NavNode[]): NavPoint[] {
  const points: NavPoint[] = [];
  let anchor = from;
  let previous: NavPoint | null = null;
  for (const node of nodes) {
    const end = grid.walk(anchor, node.x, node.z);
    const straight = end !== null && Math.abs(end - node.y) <= STEP_HEIGHT
      && Math.hypot(node.x - anchor.x, node.z - anchor.z) <= MAX_LEG;
    if (!straight && previous) {
      points.push(previous);
      anchor = previous;
    }
    previous = node;
  }
  if (previous) points.push(previous);
  return points;
}

/** A binary min-heap of nodes by priority (stale entries are skipped by the search). */
class Heap {
  private readonly items: { node: NavNode; priority: number }[] = [];

  push(node: NavNode, priority: number): void {
    const { items } = this;
    let i = items.length;
    items.push({ node, priority });
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (items[up].priority <= priority) break;
      items[i] = items[up];
      i = up;
    }
    items[i] = { node, priority };
  }

  pop(): NavNode | null {
    const { items } = this;
    if (!items.length) return null;
    const top = items[0].node;
    const last = items.pop();
    if (last && items.length) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= items.length) break;
        if (child + 1 < items.length && items[child + 1].priority < items[child].priority) child++;
        if (items[child].priority >= last.priority) break;
        items[i] = items[child];
        i = child;
      }
      items[i] = last;
    }
    return top;
  }
}
