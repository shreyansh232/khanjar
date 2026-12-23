// Plain 2D (ground-plane) maths shared by the pure AI modules. X/Z only; Y is up.
import type { Vec2 } from '../world/layout';

export interface P2 {
  x: number;
  z: number;
}

export function p2([x, z]: Vec2): P2 {
  return { x, z };
}

export function distanceXZ(a: P2, b: P2): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/** Yaw that faces from `from` towards `to`; 0 faces +Z. */
export function headingTo(from: P2, to: P2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Wraps an angle into (-PI, PI]. */
export function wrapAngle(a: number): number {
  const wrapped = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/** Turns `current` towards `goal` by at most `maxStep` radians. */
export function turnToward(current: number, goal: number, maxStep: number): number {
  const delta = wrapAngle(goal - current);
  if (Math.abs(delta) <= maxStep) return goal;
  return current + Math.sign(delta) * maxStep;
}

/** The point of the polyline through `points` nearest to `p`. */
export function closestOnRoute(points: readonly Vec2[], p: P2): P2 {
  let best = p2(points[0]);
  for (let i = 1; i < points.length; i++) {
    const a = p2(points[i - 1]);
    const [bx, bz] = points[i];
    const dx = bx - a.x;
    const dz = bz - a.z;
    const length = dx * dx + dz * dz;
    const t = length ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0;
    const on = { x: a.x + dx * t, z: a.z + dz * t };
    if (distanceXZ(on, p) < distanceXZ(best, p)) best = on;
  }
  return best;
}
