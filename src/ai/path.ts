// Waypoint following for routes: which point is next, and how far to step towards it.
import type { Vec2 } from '../world/layout';
import { p2, type P2 } from './geometry';

export type RouteMode = 'loop' | 'pingpong';

/** Tracks the next waypoint on a polyline, looping or bouncing at the ends. */
export class RouteCursor {
  private current: number;
  private direction: 1 | -1;

  constructor(
    private readonly points: readonly Vec2[],
    private readonly mode: RouteMode,
    private readonly start = 0,
    private readonly startDirection: 1 | -1 = 1,
  ) {
    if (points.length < 2) throw new Error('A route needs at least two points');
    this.current = start;
    this.direction = startDirection;
  }

  get index(): number {
    return this.current;
  }

  get point(): P2 {
    return p2(this.points[this.current]);
  }

  /** Moves on to the following waypoint. */
  next(): void {
    if (this.mode === 'loop') {
      this.current = (this.current + 1) % this.points.length;
      return;
    }
    const last = this.points.length - 1;
    if (this.current + this.direction < 0 || this.current + this.direction > last) {
      this.direction = this.direction === 1 ? -1 : 1;
    }
    this.current += this.direction;
  }

  /** Index of the waypoint nearest to `pos`; used when rejoining a route. */
  nearestIndex(pos: P2): number {
    let best = 0;
    let bestDist = Infinity;
    this.points.forEach(([x, z], i) => {
      const d = Math.hypot(x - pos.x, z - pos.z);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    return best;
  }

  rejoinAt(index: number): void {
    this.current = index;
  }

  reset(): void {
    this.current = this.start;
    this.direction = this.startDirection;
  }
}

export interface StepResult extends P2 {
  arrived: boolean;
}

/** Moves `pos` up to `distance` towards `goal`; `arrived` once it lands on it. */
export function stepToward(pos: P2, goal: P2, distance: number): StepResult {
  const dx = goal.x - pos.x;
  const dz = goal.z - pos.z;
  const remaining = Math.hypot(dx, dz);
  if (remaining <= distance) return { x: goal.x, z: goal.z, arrived: true };
  const k = distance / remaining;
  return { x: pos.x + dx * k, z: pos.z + dz * k, arrived: false };
}
