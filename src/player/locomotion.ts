// Pure movement maths for the player: tuning constants, camera-relative input, smoothing.
import type { AnimName, Gait, PlayerMode } from '../core/types';

export const MOVE = {
  /** Running into a wall at more than this rocks him, m/s, by this much force per m/s lost. */
  bumpFrom: 2.5,
  bumpForce: 0.13,
  walkSpeed: 1.5,
  runSpeed: 4.8,
  /** A run held straight this long starts building into a sprint, and is one after `sprintBuild` more, s. */
  sprintAfter: 0.7,
  sprintBuild: 0.9,
  sprintSpeed: 6.2,
  /** Turning faster than this spoils the run-up, rad/s. */
  sprintTurn: 2.2,
  /** Free-running (run + jump held) is quick from the first step. */
  freeRunSpeed: 5.6,
  /** Push of the legs from a standstill, m/s², and the share of it gone by top speed. */
  accel: 17,
  accelFade: 0.6,
  brake: 13,
  /** Letting go of a walk or run in the open he takes his last strides to pull up, braking only this hard. */
  openBrake: 9,
  /** Running back the way he came: past this angle (rad) and speed he plants a foot and brakes hard before he turns. */
  plantAngle: 2.2,
  plantSpeed: 2.6,
  plantBrake: 19,
  plantTurnRate: 3,
  /** He turns first and runs after: share of his speed left while he faces this far off his way (rad). */
  turnFirst: 0.3,
  turnFirstFrom: 0.9,
  turnFirstAt: 2,
  /** Air steering, m/s² — a jump mostly keeps its take-off momentum. */
  airAccel: 4,
  gravity: 22,
  jumpSpeed: 8.6,
  /** Knees bend this long before he leaves the ground, s. */
  jumpGather: 0.06,
  /** A landing he does not roll out of costs this share of his speed per m/s over `landEasy`, at most `landMost`. */
  landEasy: 4,
  landLoss: 0.05,
  landMost: 0.5,
  /** Grace period after running off an edge during which Space still jumps. */
  coyoteTime: 0.12,
  /** Turn rate toward the movement direction, rad/s: sharp from a standstill, wide arcs at speed. */
  turnRate: 11,
  runTurnRate: 5.5,
} as const;

/** What a landing does to him, by the speed he hits the ground at, m/s (gravity makes 4 m of drop 13, 7 m 17.5, 14 m 25). */
export const FALL = {
  /** Up to `safe` it costs nothing; health lost then climbs along `curve` to all of it at `deadly`. */
  safe: 13.5,
  deadly: 24,
  curve: 1.4,
  /** Rolling out of it takes this share of the hurt; a deliberate free-run down is ready for more to begin with. */
  rolled: 0.45,
  controlledSafe: 19,
  /** Landing harder than this without a roll buckles his knees: seconds lost at `stagger` and at `deadly`. */
  stagger: 11.5,
  staggerTime: [0.45, 1.1],
} as const;

/** How a landing was broken: not at all, by a roll, by a roll he had planned, or by something soft underfoot. */
export type Cushion = 'none' | 'roll' | 'controlled' | 'soft';

/** Share of his full health (0..1) a landing at `impact` m/s costs. */
export function fallHurt(impact: number, cushion: Cushion): number {
  if (cushion === 'soft') return 0;
  if (impact >= FALL.deadly) return 1;
  const safe = cushion === 'controlled' ? FALL.controlledSafe : FALL.safe;
  const share = Math.max(0, (impact - safe) / (FALL.deadly - safe)) ** FALL.curve;
  return cushion === 'none' ? share : share * FALL.rolled;
}

/** Seconds he needs to get up from a landing at `impact` m/s without a roll; 0 when he keeps his feet. */
export function landingStagger(impact: number): number {
  if (impact < FALL.stagger) return 0;
  const [least, most] = FALL.staggerTime;
  return least + (most - least) * Math.min(1, (impact - FALL.stagger) / (FALL.deadly - FALL.stagger));
}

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

/** Exponential smoothing factor for a rate over a frame. */
export function smoothing(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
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
