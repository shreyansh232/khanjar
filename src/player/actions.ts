// Timed, scripted moves that take control of the body: the landing roll, the vault, and the leap
// strike (dropping onto someone from above). Melee moves live in combatMoves.ts.
import type { AnimName, PlayerAction } from '../core/types';
import { arcPoint, PARKOUR, type Vec3 } from './parkour';

/** Landing roll length, s; falls faster than ROLL_IMPACT (m/s) while moving end in a roll. */
export const ROLL_TIME = 0.75;
export const ROLL_IMPACT = 9;
/** A deliberate drop (free-run down) rolls out of a smaller fall too. */
export const ROLL_IMPACT_CONTROLLED = 5.5;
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

/** Rolls out of a hard landing, keeping the run's momentum. */
export function roll(dir: { x: number; z: number }, speed: number): PlayerAction {
  let time = 0;
  return {
    update(dt) {
      time += dt;
      return { position: null, drive: { x: dir.x * speed, z: dir.z * speed }, anim: 'roll', done: time >= ROLL_TIME };
    },
  };
}

/** Buckles under a hard landing for `seconds`, then rises; nothing else can be done meanwhile. */
export function buckle(seconds: number): PlayerAction {
  let time = 0;
  return {
    update(dt) {
      time += dt;
      return { position: null, anim: 'land', done: time >= seconds };
    },
  };
}

/** A quick hop over a low obstacle (or, taking `time`, a scramble up onto a tall one). */
export function vault(from: Vec3, to: Vec3, rise: number, time: number = PARKOUR.vaultTime): PlayerAction {
  let t = 0;
  return {
    update(dt) {
      t = Math.min(1, t + dt / time);
      return { position: arcPoint(from, to, t, rise + 0.25), anim: 'jump', done: t >= 1 };
    },
  };
}

/** Drops onto a victim below: falls along an arc, stabs on landing, then recovers. */
export function leapStrike(from: Vec3, to: Vec3, onHit: () => void): PlayerAction {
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
