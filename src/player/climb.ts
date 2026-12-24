// Pure geometry for wall climbing on axis-aligned building boxes, and for "what am I standing on".
import type { Box3, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Vec2 } from './locomotion';

export const CLIMB = {
  /** Push away from the wall when letting go / when kicking off it. */
  dropSpeed: 0.8,
  jumpOffSpeed: 5.5,
  /** No re-grab for this long after letting go. */
  regrabDelay: 0.45,
  /** How directly the input must point into the wall to grab it (cosine). */
  grabAlignment: 0.5,
} as const;

/**
 * Outward normal of the box face the body at `pos` is before: the one it stands farthest out from. At a corner that is not
 * the nearest: level with the end wall he is no distance from its plane, and still in front of the other.
 */
export function wallNormal(box: Box3, pos: Vector3): Vec2 {
  const out: Array<[number, Vec2]> = [
    [box.min.x - pos.x, { x: -1, z: 0 }],
    [pos.x - box.max.x, { x: 1, z: 0 }],
    [box.min.z - pos.z, { x: 0, z: -1 }],
    [pos.z - box.max.z, { x: 0, z: 1 }],
  ];
  return out.sort((a, b) => b[0] - a[0])[0][1];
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
    // A plank lies level with the roofs it spans: when both are underfoot it is the plank he steps on.
    if (!best || box.max.y > best.box.max.y || (box.max.y === best.box.max.y && c.tag === 'plank')) best = c;
  }
  return best;
}

/** Roofs are building tops and planks. */
export function isRoof(c: Collider | null): boolean {
  return !!c && (c.climbable || c.tag === 'plank');
}
