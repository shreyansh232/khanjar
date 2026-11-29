// Pure geometry for wall climbing on axis-aligned building boxes, and for "what am I standing on".
import type { Box3, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Vec2 } from './locomotion';

export const CLIMB = {
  /** One hold-to-hold pull-up, s (quicker while free-running). */
  hopTime: 0.52,
  fastHopTime: 0.36,
  mantleTime: 0.45,
  /** How far onto the roof the mantle carries the body. */
  mantleInset: 0.7,
  /** Push away from the wall when letting go / when jumping off it. */
  dropSpeed: 2,
  jumpOffSpeed: 5.5,
  /** No re-grab for this long after letting go. */
  regrabDelay: 0.45,
  /** How directly the input must point into the wall to grab it (cosine). */
  grabAlignment: 0.5,
  /** A route this close along the wall (from the body centre) can be grabbed, m. */
  grabReach: 0.8,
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
