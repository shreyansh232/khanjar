// Pure movement maths for the player: tuning constants, camera-relative input, smoothing.
import type { AnimName, Gait, PlayerMode } from '../core/types';

export const MOVE = {
  walkSpeed: 1.5,
  runSpeed: 4.8,
  /** Free-running (run + jump held) is a little faster than a plain run. */
  freeRunSpeed: 5.6,
  /** Ground acceleration / braking, m/s². */
  accel: 16,
  brake: 20,
  /** Air steering, m/s² — a jump mostly keeps its take-off momentum. */
  airAccel: 4,
  gravity: 22,
  jumpSpeed: 8.6,
  /** Grace period after running off an edge during which Space still jumps. */
  coyoteTime: 0.12,
  /** Turn rate toward the movement direction, rad/s: sharp from a standstill, wide arcs at speed. */
  turnRate: 11,
  runTurnRate: 5.5,
  /** Lean into turns: radians of bank per (rad/s of turning × m/s of speed), and the cap. */
  bankPerTurnSpeed: 0.018,
  maxBank: 0.22,
} as const;

export interface Vec2 { x: number; z: number }

/** Unit (or zero) world direction for WASD relative to a camera yaw. Yaw 0 looks along +Z. */
export function inputDirection(cameraYaw: number, forward: number, strafe: number): Vec2 {
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  // Forward (sin, cos); right of a +Z-facing view is -X, i.e. (-cos, sin).
  const x = sin * forward - cos * strafe;
  const z = cos * forward + sin * strafe;
  const len = Math.hypot(x, z);
  return len < 1e-6 ? { x: 0, z: 0 } : { x: x / len, z: z / len };
}

/** Moves (x, z) toward (tx, tz) by at most `maxDelta`. */
export function approachVec(x: number, z: number, tx: number, tz: number, maxDelta: number): Vec2 {
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  if (dist <= maxDelta || dist < 1e-9) return { x: tx, z: tz };
  const k = maxDelta / dist;
  return { x: x + dx * k, z: z + dz * k };
}

/** Wraps an angle into (-π, π]. */
export function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  let r = ((a + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (r === -Math.PI) r = Math.PI;
  return r;
}

/** Rotates `angle` toward `target` along the shorter arc by at most `maxStep`. */
export function turnToward(angle: number, target: number, maxStep: number): number {
  const diff = wrapAngle(target - angle);
  if (Math.abs(diff) <= maxStep) return wrapAngle(target);
  return wrapAngle(angle + Math.sign(diff) * maxStep);
}

/** Yaw that faces along (x, z). */
export function yawOf(x: number, z: number): number {
  return Math.atan2(x, z);
}

export function gaitFor(moving: boolean, running: boolean): Gait {
  if (!moving) return 'idle';
  return running ? 'run' : 'walk';
}

/** Gait shown (and seen by guards) for an actual ground speed, so animation never lags the body. */
export function gaitOfSpeed(speed: number): Gait {
  if (speed < 0.25) return 'idle';
  return speed < (MOVE.walkSpeed + MOVE.runSpeed) / 2 ? 'walk' : 'run';
}

export function speedFor(gait: Gait): number {
  if (gait === 'run') return MOVE.runSpeed;
  return gait === 'walk' ? MOVE.walkSpeed : 0;
}

/** Looping animation for a locomotion state; brief hops off kerbs keep the walk cycle. */
export function locomotionAnim(mode: PlayerMode, gait: Gait, vy: number, airTime: number): AnimName {
  if (mode === 'climb') return 'climb';
  if (mode === 'air') {
    if (vy > 0) return 'jump';
    if (airTime > 0.25 || vy < -4) return 'fall';
  }
  return gait;
}
