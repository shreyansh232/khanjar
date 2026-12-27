// Pure detection maths: can a guard see the player, how fast does suspicion fill,
// and is the player hidden in a crowd. Line of sight is checked by the caller.
import type { Gait, PlayerMode } from '../core/types';
import type { P2 } from './geometry';
import { distanceXZ, wrapAngle } from './geometry';

export const DETECTION = {
  /** Full view-cone angle, degrees. */
  fovDegrees: 110,
  range: 18,
  /** Blended players can only be noticed this close. */
  blendedRange: 4,
  blendRadius: 2.5,
  blendNeighbours: 2,
  /** Two who stand and talk make company for a man this near them, as he must be to hear them. */
  companyRadius: 4,
  /** Fill per second at the edge of range and the extra added up close. */
  baseRate: 0.15,
  closeRate: 1.6,
  /** Meter loss per second while unseen. */
  decayRate: 0.3,
  roofFactor: 1.5,
} as const;

/** How conspicuous each gait is; running more than doubles a walk. */
const GAIT_FACTOR: Record<Gait, number> = { idle: 0.5, walk: 0.7, run: 1.6, sneak: 0.4 };

/**
 * To the watch of a public street a man on foot is a passer-by: walking or standing alone he is minded only this near, and
 * slowly; running, from farther. Among people he is nobody.
 */
const STREET = { calmWithin: 3, calmShare: 0.2, runWithin: 7, runShare: 0.4 };

/** Where the watch's eyes aim on him, over his feet, m: his chest, as high as he carries it. */
export const chestHeight = (gait: Gait): number => (gait === 'sneak' ? 0.9 : 1.2);

export interface PlayerExposure {
  distance: number;
  gait: Gait;
  mode: PlayerMode;
  onRoof: boolean;
  blended: boolean;
  /** Seen by the watch of a public street, who have no word of him. */
  passerBy?: boolean;
}

/** In a hall without a lamp a man is made out only half as far: he counts as twice as far off as he is. */
export const seenAt = (distance: number, dark: boolean): number => (dark ? distance * 2 : distance);

/** First sight builds suspicion slowly: a share `SIGHT_RAMP.start` of the rate, rising to all of it over `seconds`. */
const SIGHT_RAMP = { start: 0.3, seconds: 2.5, closeInside: 3.5 };

/** Multiplier on suspicion after `seen` seconds in view at `distance` (close up there is no grace). */
export function sightRamp(seen: number, distance: number): number {
  if (distance <= SIGHT_RAMP.closeInside) return 1;
  return SIGHT_RAMP.start + (1 - SIGHT_RAMP.start) * Math.min(1, seen / SIGHT_RAMP.seconds);
}

/** True when `point` lies within the guard's horizontal view cone and range. */
export function inViewCone(eye: P2, facing: number, point: P2): boolean {
  const distance = distanceXZ(eye, point);
  if (distance > DETECTION.range) return false;
  if (distance < 0.01) return true;
  const toPoint = Math.atan2(point.x - eye.x, point.z - eye.z);
  const halfFov = (DETECTION.fovDegrees * Math.PI) / 360;
  return Math.abs(wrapAngle(toPoint - facing)) <= halfFov;
}

/** Meter fill per second for a player the guard can currently see. */
export function detectionRate(e: PlayerExposure): number {
  if (e.mode === 'dead' || e.distance > DETECTION.range) return 0;
  if (e.blended && e.distance > DETECTION.blendedRange) return 0;
  const closeness = 1 - e.distance / DETECTION.range;
  const proximity = DETECTION.baseRate + DETECTION.closeRate * closeness * closeness;
  return proximity * movementFactor(e) * (e.onRoof ? DETECTION.roofFactor : 1) * (e.passerBy ? streetShare(e) : 1);
}

/** How much of the usual attention a passer-by draws. */
function streetShare({ mode, gait, onRoof, blended, distance }: PlayerExposure): number {
  if (onRoof || mode === 'climb') return 1;
  if (gait === 'run' || mode === 'air') return distance <= STREET.runWithin ? STREET.runShare : 0;
  return !blended && distance <= STREET.calmWithin ? STREET.calmShare : 0;
}

/** Climbing and leaping are as conspicuous as running. */
function movementFactor(e: PlayerExposure): number {
  if (e.mode === 'climb' || e.mode === 'air') return GAIT_FACTOR.run;
  return GAIT_FACTOR[e.gait];
}

/** Fills the meter by `rate`, or decays it when `rate` is 0. Clamped to 0..1. */
export function stepMeter(meter: number, rate: number, dt: number): number {
  const next = rate > 0 ? meter + rate * dt : meter - DETECTION.decayRate * dt;
  return Math.min(1, Math.max(0, next));
}

export function countWithin(center: P2, others: readonly P2[], radius: number): number {
  let count = 0;
  for (const other of others) if (distanceXZ(center, other) <= radius) count++;
  return count;
}

export interface BlendCheck {
  mode: PlayerMode;
  gait: Gait;
  onRoof: boolean;
  /** Civilians within the blend radius. */
  neighbours: number;
}

/** Hidden in a crowd: calm and upright, on the street, with enough civilians close by. */
export function isBlended(p: BlendCheck): boolean {
  return p.mode === 'ground' && !p.onRoof && p.gait !== 'run' && p.gait !== 'sneak' && p.neighbours >= DETECTION.blendNeighbours;
}
