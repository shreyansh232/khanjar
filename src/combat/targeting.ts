// Pure soft lock-on: the threat the player is pushing toward (stick / WASD relative to the camera),
// with hysteresis so the lock only flicks to another enemy on a clear change of aim.
import { wrapAngle } from '../ai/geometry';

export interface LockCandidate {
  id: number;
  x: number;
  z: number;
}

export const LOCK = {
  /** Enemies farther than this can't be locked, m. */
  range: 9,
  /** Half-angle of the aim cone, radians. */
  cone: (75 * Math.PI) / 180,
  /** Score = metres + radians off-aim × this. */
  anglePenalty: 3,
  /** A new candidate must beat the current lock by this much. */
  hysteresis: 0.8,
} as const;

/** Id of the enemy to lock onto, or null. `aim` is the yaw the player is pushing toward, or null for no input. */
export function pickLock(
  origin: { x: number; z: number }, aim: number | null, candidates: readonly LockCandidate[], current: number | null,
): number | null {
  const inRange = candidates.filter((c) => distance(origin, c) <= LOCK.range);
  const kept = inRange.find((c) => c.id === current) ?? null;
  if (aim === null) return kept ? kept.id : nearest(origin, inRange);
  const score = (c: LockCandidate): number => distance(origin, c) + offAim(origin, aim, c) * LOCK.anglePenalty;
  const aimed = inRange.filter((c) => offAim(origin, aim, c) <= LOCK.cone);
  const best = aimed.reduce<LockCandidate | null>((b, c) => (!b || score(c) < score(b) ? c : b), null);
  if (!best) return kept ? kept.id : nearest(origin, inRange);
  if (kept && kept !== best && offAim(origin, aim, kept) <= LOCK.cone && score(best) > score(kept) - LOCK.hysteresis) {
    return kept.id;
  }
  return best.id;
}

/** Radians between `yaw` and the direction from `origin` to `point`. */
export function offAim(origin: { x: number; z: number }, yaw: number, point: { x: number; z: number }): number {
  const dx = point.x - origin.x;
  const dz = point.z - origin.z;
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw));
}

function distance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function nearest(origin: { x: number; z: number }, candidates: readonly LockCandidate[]): number | null {
  const best = candidates.reduce<LockCandidate | null>(
    (b, c) => (!b || distance(origin, c) < distance(origin, b) ? c : b), null);
  return best ? best.id : null;
}
