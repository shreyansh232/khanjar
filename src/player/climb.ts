// Pure geometry for wall climbing on axis-aligned building boxes, and for "what am I standing on".
import type { Box3, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Vec2 } from './locomotion';

export const CLIMB = {
  speed: 2.5,
  shimmySpeed: 1.2,
  /** Once the feet are this far below the roof edge the hands reach it and the mantle starts. */
  reach: 1.5,
  mantleTime: 0.55,
  /** How far onto the roof the mantle carries the body. */
  mantleInset: 0.7,
  /** Push away from the wall when letting go. */
  dropSpeed: 2,
  /** No re-grab for this long after dropping. */
  regrabDelay: 0.45,
  /** How directly the input must point into the wall to grab it (cosine). */
  grabAlignment: 0.5,
} as const;

/** Outward normal of the box face the body at `pos` is pressed against (nearest face in XZ). */
export function wallNormal(box: Box3, pos: Vector3): Vec2 {
  const gaps: Array<[number, Vec2]> = [
    [Math.abs(pos.x - box.min.x), { x: -1, z: 0 }],
    [Math.abs(pos.x - box.max.x), { x: 1, z: 0 }],
    [Math.abs(pos.z - box.min.z), { x: 0, z: -1 }],
    [Math.abs(pos.z - box.max.z), { x: 0, z: 1 }],
  ];
  gaps.sort((a, b) => a[0] - b[0]);
  return gaps[0][1];
}

/** True when the movement direction points into the wall firmly enough to grab it. */
export function pushesInto(dir: Vec2, normal: Vec2): boolean {
  return -(dir.x * normal.x + dir.z * normal.z) >= CLIMB.grabAlignment;
}

/** Places the body flush against the face (`radius` out from it), keeping it within the face's span. */
export function snapToFace(box: Box3, normal: Vec2, pos: Vector3, radius: number): void {
  const gap = radius + 1e-3;
  if (normal.x !== 0) {
    pos.x = normal.x > 0 ? box.max.x + gap : box.min.x - gap;
    pos.z = clamp(pos.z, box.min.z + radius, box.max.z - radius);
  } else {
    pos.z = normal.z > 0 ? box.max.z + gap : box.min.z - gap;
    pos.x = clamp(pos.x, box.min.x + radius, box.max.x - radius);
  }
}

/** Where a mantle ends: on the roof, `inset` metres in from the edge. */
export function mantleTarget(box: Box3, normal: Vec2, pos: Vector3, inset: number): { x: number; y: number; z: number } {
  return { x: pos.x - normal.x * inset, y: box.max.y, z: pos.z - normal.z * inset };
}

export function readyToMantle(feetY: number, roofY: number): boolean {
  return feetY + CLIMB.reach >= roofY;
}

/** The highest collider whose top the feet rest on, or null when standing on open ground. */
export function surfaceUnder(colliders: readonly Collider[], pos: Vector3, radius: number): Collider | null {
  let best: Collider | null = null;
  for (const c of colliders) {
    const { box } = c;
    if (Math.abs(box.max.y - pos.y) > 0.02) continue;
    if (pos.x + radius <= box.min.x || pos.x - radius >= box.max.x) continue;
    if (pos.z + radius <= box.min.z || pos.z - radius >= box.max.z) continue;
    if (!best || box.max.y > best.box.max.y) best = c;
  }
  return best;
}

/** Roofs are building tops and planks. */
export function isRoof(c: Collider | null): boolean {
  return !!c && (c.climbable || c.tag === 'plank');
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
