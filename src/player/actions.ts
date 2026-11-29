// Timed, scripted moves that take control of the body: the stab, the vault,
// and the leap strike (dropping onto someone from above).
import type { AnimName } from '../core/types';
import { arcPoint, PARKOUR, type Vec3 } from './parkour';

export const STAB = { hitAt: 0.3, duration: 0.8 } as const;
/** Landing roll length, s; falls faster than ROLL_IMPACT (m/s) while moving end in a roll. */
export const ROLL_TIME = 0.75;
export const ROLL_IMPACT = 12;
export const LEAP = {
  /** Victims at most this far out (ground plane) and this far below can be leapt onto, m. */
  reach: 4.5,
  minDrop: 1.2,
  maxDrop: 10,
  /** Land this far short of the victim so the bodies don't overlap, m. */
  landShort: 0.45,
  lift: 0.7,
  /** Time to recover after landing on the victim, s. */
  recover: 0.45,
} as const;

interface Step {
  /** Where the body should be now, or null to move under physics (standing moves, rolls). */
  position: Vec3 | null;
  /** Horizontal velocity to hold while under physics; standing still when absent. */
  drive?: { x: number; z: number };
  anim: AnimName;
  /** True once the move is over and normal control resumes. */
  done: boolean;
}

export interface Action {
  update(dt: number): Step;
}

/** A standing stab; `onHit` fires when the blade lands. */
export function stab(onHit: () => void): Action {
  let time = 0;
  let pending: (() => void) | null = onHit;
  return {
    update(dt) {
      time += dt;
      if (pending && time >= STAB.hitAt) {
        pending();
        pending = null;
      }
      return { position: null, anim: 'stab', done: time >= STAB.duration };
    },
  };
}

/** Rolls out of a hard landing, keeping the run's momentum. */
export function roll(dir: { x: number; z: number }, speed: number): Action {
  let time = 0;
  return {
    update(dt) {
      time += dt;
      return { position: null, drive: { x: dir.x * speed, z: dir.z * speed }, anim: 'roll', done: time >= ROLL_TIME };
    },
  };
}

/** A quick hop over a low obstacle. */
export function vault(from: Vec3, to: Vec3, rise: number): Action {
  let t = 0;
  return {
    update(dt) {
      t = Math.min(1, t + dt / PARKOUR.vaultTime);
      return { position: arcPoint(from, to, t, rise + 0.25), anim: 'jump', done: t >= 1 };
    },
  };
}

/** Drops onto a victim below: falls along an arc, stabs on landing, then recovers. */
export function leapStrike(from: Vec3, to: Vec3, onHit: () => void): Action {
  const duration = Math.min(0.85, Math.max(0.4, 0.3 + (from.y - to.y) * 0.06));
  let time = 0;
  let pending: (() => void) | null = onHit;
  return {
    update(dt) {
      time += dt;
      const t = Math.min(1, time / duration);
      if (pending && t >= 1) {
        pending();
        pending = null;
      }
      const anim: AnimName = time >= duration - 0.25 ? 'stab' : 'fall';
      return { position: arcPoint(from, to, t, LEAP.lift), anim, done: time >= duration + LEAP.recover };
    },
  };
}
