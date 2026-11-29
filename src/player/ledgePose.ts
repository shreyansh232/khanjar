// Where the climber's body, hands and feet go for a given hold on a ledge face (pure geometry).
// Rig numbers were measured from the character: shoulders 1.36 m up and 0.18 m either side of the
// spine, arm 0.47 m (0.44 m used so the elbow never locks), knuckles 6 cm above the wrist.
import { Vector3 } from 'three';
import { CLIMBER, SHELF_TOP, bodyOutOf } from '../world/ledgeRows';
import { facePoint, type LedgeFace } from '../world/ledges';

export const RIG = {
  shoulderHeight: 1.36,
  shoulderHalf: 0.18,
  /** Shoulders sit this far behind the root, away from the wall. */
  shoulderBack: 0.03,
  armReach: 0.44,
  wristBelowGrip: 0.05,
  wristIntoWall: 0,
  /** Ankle height above the sole. */
  ankle: 0.09,
} as const;


export type Hand = 'L' | 'R';
export interface Grip { row: number; u: number }
export interface Pose { grips: Record<Hand, Grip>; bodyU: number; bodyRow: number }

export function poseAt(row: number, u: number): Pose {
  const half = CLIMBER.handSpacing / 2;
  return { grips: { L: { row, u: u - half }, R: { row, u: u + half } }, bodyU: u, bodyRow: row };
}

function vec(p: { x: number; y: number; z: number }): Vector3 {
  return new Vector3(p.x, p.y, p.z);
}

/** Feet position of the hanging body for `pose`. */
export function bodyPoint(face: LedgeFace, pose: Pose): Vector3 {
  const row = face.rows[pose.bodyRow];
  return vec(facePoint(face, pose.bodyU, row.feet, bodyOutOf(row)));
}

/** The grip itself: the top edge of the ledge. */
export function gripPoint(face: LedgeFace, g: Grip): Vector3 {
  const row = face.rows[g.row];
  return vec(facePoint(face, g.u, row.y, row.out));
}

/** Where the wrist goes: just under and behind the edge, so the palm lies on it and the fingers curl over. */
export function wristTarget(face: LedgeFace, g: Grip): Vector3 {
  const row = face.rows[g.row];
  return vec(facePoint(face, g.u, row.y - RIG.wristBelowGrip, row.out - RIG.wristIntoWall));
}

const ALONG = new Vector3();
const NORMAL = new Vector3();

/** The shoulder for `hand` of a body standing at `feet` facing the wall. */
export function shoulderPoint(face: LedgeFace, feet: Vector3, hand: Hand): Vector3 {
  const side = hand === 'L' ? -1 : 1;
  return feet.clone()
    .addScaledVector(ALONG.set(face.along.x, 0, face.along.z), side * RIG.shoulderHalf)
    .addScaledVector(NORMAL.set(face.normal.x, 0, face.normal.z), RIG.shoulderBack)
    .setY(feet.y + RIG.shoulderHeight);
}

/** `target` pulled in toward `shoulder` until it is within arm's reach. */
export function withinReach(target: Vector3, shoulder: Vector3): Vector3 {
  const offset = target.clone().sub(shoulder);
  const length = offset.length();
  return length <= RIG.armReach ? target : shoulder.clone().addScaledVector(offset, RIG.armReach / length);
}

/**
 * Foot target for a body whose soles are at `feet`: pressed against the wall (higher when the wall is far
 * under a deep ledge), or flat on the chhajja once the soles are near its top.
 */
export function footTarget(face: LedgeFace, feet: Vector3, u: number, side: -1 | 1): Vector3 {
  const out = outAt(face, feet);
  // Soles reach back toward the wall, but no further than the legs allow (hanging off a deep chhajja they dangle).
  const horizontal = legReach(Math.max(0, out - 0.1));
  // Near the chhajja they stay with the body instead of reaching in under (or through) the slab.
  const wallOut = Math.max(0.1, out - horizontal) + (out - Math.max(0.1, out - horizontal)) * smoothBump(feet.y, SHELF_TOP, 0.7, 0.3);
  const wall = facePoint(face, u + side * 0.13, feet.y + RIG.ankle + horizontal * 0.2, wallOut);
  const standing = smoothBump(feet.y, SHELF_TOP, 0.35, 0);
  const flat = facePoint(face, u + side * 0.13, feet.y + RIG.ankle, out);
  return vec(wall).lerp(vec(flat), standing);
}

/** Soles are pressed to the wall up to this far from the body; beyond it they hang nearly straight down. */
const PRESS_REACH = 0.26;
const DANGLE_REACH = 0.12;

function legReach(gap: number): number {
  if (gap <= PRESS_REACH) return gap;
  return Math.max(DANGLE_REACH, PRESS_REACH - (gap - PRESS_REACH) * 0.75);
}

/** 1 within `plateau` of `centre`, easing to 0 over a further `fall` on both sides. */
function smoothBump(y: number, centre: number, fall: number, plateau: number): number {
  const t = Math.min(1, Math.max(0, 1 - (Math.abs(y - centre) - plateau) / fall));
  return t * t * (3 - 2 * t);
}

/** Distance of `p` from the wall plane. */
export function outAt(face: LedgeFace, p: { x: number; z: number }): number {
  return (p.x - face.origin.x) * face.normal.x + (p.z - face.origin.z) * face.normal.z;
}
