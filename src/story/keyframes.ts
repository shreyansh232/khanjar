// Pure camera keyframe maths: easing curves and sampling an eased camera move at a moment in a shot.

export type Vec3 = readonly [x: number, y: number, z: number];

/** `inOut` starts and settles gently (the default), `out` decelerates, `in` accelerates. */
export type Ease = 'linear' | 'in' | 'out' | 'inOut';

/** Where the camera is and what it looks at, `t` seconds into the shot. `fov` is vertical, degrees. */
export interface CameraKey {
  readonly t: number;
  readonly pos: Vec3;
  readonly look: Vec3;
  readonly fov?: number;
}

export interface CameraPose {
  pos: Vec3;
  look: Vec3;
  fov: number;
}

export const DEFAULT_FOV = 60;

export function ease(kind: Ease, x: number): number {
  const t = Math.min(1, Math.max(0, x));
  switch (kind) {
    case 'linear': return t;
    case 'in': return t * t * t;
    case 'out': return 1 - (1 - t) ** 3;
    case 'inOut': return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  }
}

export function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * The camera at `t`: before the first key it holds the first, after the last it holds the last, and
 * between two keys it eases from one to the next. Keys must be sorted by `t`.
 */
export function sampleCamera(keys: readonly CameraKey[], t: number, curve: Ease = 'inOut'): CameraPose {
  if (keys.length === 0) throw new Error('a camera move needs at least one key');
  const next = keys.findIndex((k) => k.t > t);
  if (next === -1) return poseOf(keys[keys.length - 1]);
  if (next === 0) return poseOf(keys[0]);
  const a = keys[next - 1];
  const b = keys[next];
  const k = ease(curve, (t - a.t) / (b.t - a.t));
  const fovA = a.fov ?? DEFAULT_FOV;
  return { pos: lerp3(a.pos, b.pos, k), look: lerp3(a.look, b.look, k), fov: fovA + ((b.fov ?? DEFAULT_FOV) - fovA) * k };
}

function poseOf(key: CameraKey): CameraPose {
  return { pos: key.pos, look: key.look, fov: key.fov ?? DEFAULT_FOV };
}

/** Turns `current` toward `goal` (radians, the short way round) at `rate` per second, smoothly. */
export function followAngle(current: number, goal: number, rate: number, dt: number): number {
  const delta = Math.atan2(Math.sin(goal - current), Math.cos(goal - current));
  return current + delta * (1 - Math.exp(-rate * dt));
}

/** `offset` turned by `yaw` about the vertical axis (local +Z ahead becomes the facing direction). */
export function turnBy(offset: Vec3, yaw: number): Vec3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [offset[0] * c + offset[2] * s, offset[1], -offset[0] * s + offset[2] * c];
}

/** How far a camera on a shoulder drifts, m, and the slow rhythms that make the drift. */
const SWAY = 0.011;
const RHYTHMS = [[0.31, 1], [0.73, 0.45], [1.37, 0.18]] as const;

/** The drift of a hand-held camera `t` seconds in: never still, never a shake, different for every `seed`. */
export function sway(t: number, seed: number, amount = 1): Vec3 {
  const axis = (k: number): number =>
    RHYTHMS.reduce((sum, [hz, weight], i) => sum + weight * Math.sin(t * hz * Math.PI * 2 + seed * 2.4 + k * 1.9 + i * 0.8), 0);
  return [axis(0) * SWAY * amount, axis(1) * SWAY * 0.7 * amount, axis(2) * SWAY * amount];
}
