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
