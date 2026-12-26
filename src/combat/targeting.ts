// Pure soft targeting: which enemy the player means, from where he pushes the stick, where he looks and who is
// close. The same choice moves the lock ring and aims the strikes, so a blade never goes to one man while the
// ring marks another.
import { wrapAngle } from '../ai/geometry';

export interface LockCandidate {
  id: number;
  x: number;
  z: number;
  /** Winding up to strike: worth facing. */
  attacking?: boolean;
}

export interface Intent {
  /** Yaw the player pushes toward, or null with the stick at rest. */
  aim: number | null;
  /** Yaw the camera looks along. */
  view: number;
}

export const LOCK = {
  /** Enemies farther than this can't be locked, m. */
  range: 9,
  /** Half-angle of the stick's aim cone, radians: pushing toward someone inside it means him. */
  cone: (75 * Math.PI) / 180,
  /** Score = metres + radians off the stick (or, at rest, off the view) × these; lowest wins. */
  aimPenalty: 3,
  viewPenalty: 0.9,
  /** Someone winding up counts as this much closer, m. */
  attackerBonus: 0.8,
  /** The current lock counts as this much closer: another man must be clearly the better choice. */
  hysteresis: 0.7,
} as const;

type Ground = { x: number; z: number };

/** Id of the enemy the player means, or null when nobody is in `range`. */
export function pickLock(
  origin: Ground, { aim, view }: Intent, candidates: readonly LockCandidate[], current: number | null, range: number = LOCK.range,
): number | null {
  const inRange = candidates.filter((c) => distance(origin, c) <= range);
  const aimed = aim === null ? [] : inRange.filter((c) => offAim(origin, aim, c) <= LOCK.cone);
  const pool = aimed.length ? aimed : inRange;
  const [yaw, penalty] = aimed.length && aim !== null ? [aim, LOCK.aimPenalty] : [view, LOCK.viewPenalty];
  const score = (c: LockCandidate): number => distance(origin, c) + offAim(origin, yaw, c) * penalty
    - (c.attacking ? LOCK.attackerBonus : 0) - (c.id === current ? LOCK.hysteresis : 0);
  let best: LockCandidate | null = null;
  for (const c of pool) if (!best || score(c) < score(best)) best = c;
  return best?.id ?? null;
}

/** Stands for the mark in a choice among the guards: he is not one of them. */
export const MARK_ID = -1;

/**
 * Whether the mark, at arm's length, is meant over every guard within `range`. He is scored as one of them, so whoever
 * is `held` is not lost to a near tie. A man winding up has his edge over the mark only until the mark is meant: a swing
 * begun as the player strikes must not take the blow from the man the ring is on.
 */
export function meansMark(
  origin: Ground, intent: Intent, mark: Ground, guards: readonly LockCandidate[], held: number | null, range: number,
): boolean {
  const rivals = held === MARK_ID ? guards.map((g) => ({ ...g, attacking: false })) : guards;
  return pickLock(origin, intent, [...rivals, { id: MARK_ID, x: mark.x, z: mark.z }], held, range) === MARK_ID;
}

/** Radians between `yaw` and the direction from `origin` to `point`. */
export function offAim(origin: Ground, yaw: number, point: Ground): number {
  const dx = point.x - origin.x;
  const dz = point.z - origin.z;
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw));
}

function distance(a: Ground, b: Ground): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}
