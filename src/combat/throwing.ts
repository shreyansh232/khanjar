// Pure rules of the throwing knife: how many Arman carries and who the soft-lock picks.
import { RANGED } from './tuning';

const { knife } = RANGED;
/** Two victims within this angle of each other count as equally aligned, radians (1°). */
const ALIGNED = 0.0175;

/** The knives Arman carries: start with a few, pick more up, never beyond the cap. */
export class KnifeKit {
  count: number = knife.start;

  get full(): boolean {
    return this.count >= knife.max;
  }

  /** Takes one to throw; false when empty. */
  take(): boolean {
    if (this.count <= 0) return false;
    this.count--;
    return true;
  }

  /** Adds up to `n`; returns how many fit. */
  add(n: number): number {
    const fits = Math.max(0, Math.min(n, knife.max - this.count));
    this.count += fits;
    return fits;
  }

  reset(): void {
    this.count = knife.start;
  }
}

export interface ThrowCandidate<T> {
  who: T;
  x: number;
  z: number;
}

/** Angle between two yaws, radians, 0..PI. */
function yawGap(a: number, b: number): number {
  const d = Math.atan2(Math.sin(a - b), Math.cos(a - b));
  return Math.abs(d);
}

/**
 * The soft-lock: of the candidates `visible` from the thrower, the one nearest the camera's line within the
 * cone and range (ties go to the closer one), or null to throw straight ahead.
 */
export function pickThrowTarget<T>(
  from: { x: number; z: number }, cameraYaw: number, candidates: readonly ThrowCandidate<T>[],
  visible: (who: T) => boolean,
): T | null {
  let best: T | null = null;
  let bestGap = Infinity;
  let bestDistance = Infinity;
  for (const c of candidates) {
    const distance = Math.hypot(c.x - from.x, c.z - from.z);
    if (distance > knife.range || distance < 0.3) continue;
    const gap = yawGap(Math.atan2(c.x - from.x, c.z - from.z), cameraYaw);
    if (gap > knife.cone) continue;
    // Prefer the smaller gap; within a degree, whoever is closer.
    const better = gap < bestGap - ALIGNED || (gap <= bestGap + ALIGNED && distance < bestDistance);
    if (!better || !visible(c.who)) continue;
    best = c.who;
    bestGap = gap;
    bestDistance = distance;
  }
  return best;
}
