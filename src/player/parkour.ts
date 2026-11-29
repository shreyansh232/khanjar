// Pure parkour sensing on the box world: what is just ahead of the runner —
// a wall to scramble up, something low to vault, or a roof edge to leap from.
import type { Box3 } from 'three';
import type { Collider } from '../core/collision';
import type { Vec2 } from './locomotion';

export const PARKOUR = {
  /** How far ahead (from the body's edge) the runner looks for walls and obstacles, m. */
  probe: 0.6,
  /** Obstacles whose top is between these heights above the feet are vaulted. */
  vaultMin: 0.45,
  vaultMax: 1.35,
  /** Obstacles deeper than this are climbed onto instead of vaulted, m. */
  vaultMaxDepth: 2.6,
  vaultTime: 0.42,
  /** A roof edge counts once the ground just ahead drops by at least this much, m. */
  edgeDrop: 1.2,
  /** Free-run leap off an edge: forward speed and launch speed, m/s. */
  leapSpeed: 6.8,
  leapLift: 8.4,
} as const;

export interface Vec3 { x: number; y: number; z: number }

/** Point `distance` ahead of `pos` along `dir`. */
function ahead(pos: Vec3, dir: Vec2, distance: number): Vec2 {
  return { x: pos.x + dir.x * distance, z: pos.z + dir.z * distance };
}

function containsXZ(box: Box3, p: Vec2): boolean {
  return p.x > box.min.x && p.x < box.max.x && p.z > box.min.z && p.z < box.max.z;
}

/** The climbable wall directly ahead whose face rises above the feet, if any. */
export function wallAhead(colliders: readonly Collider[], pos: Vec3, dir: Vec2, radius: number): Collider | null {
  const probe = ahead(pos, dir, radius + PARKOUR.probe);
  for (const c of colliders) {
    if (c.climbable && containsXZ(c.box, probe) && c.box.max.y > pos.y + PARKOUR.vaultMax) return c;
  }
  return null;
}

/**
 * Where a vault over the low obstacle ahead lands, or null: feet on the far side, or on top
 * when the obstacle is too long to clear (a cart taken lengthwise). Only non-climbable props
 * (stalls, carts, goods) are vaulted; buildings are climbed.
 */
export function vaultLanding(colliders: readonly Collider[], pos: Vec3, dir: Vec2, radius: number): Vec3 | null {
  const probe = ahead(pos, dir, radius + PARKOUR.probe);
  for (const c of colliders) {
    if (c.climbable || !containsXZ(c.box, probe)) continue;
    const rise = c.box.max.y - pos.y;
    if (rise < PARKOUR.vaultMin || rise > PARKOUR.vaultMax) continue;
    const depth = depthAlong(c.box, pos, dir);
    if (depth > PARKOUR.vaultMaxDepth) {
      const onTop = ahead(pos, dir, radius + PARKOUR.probe + 0.3);
      return { x: onTop.x, y: c.box.max.y, z: onTop.z };
    }
    const beyond = ahead(pos, dir, depth + radius * 2 + 0.25);
    const blocked = colliders.some((o) => o !== c && containsXZ(o.box, beyond) && o.box.max.y > pos.y + 0.3);
    return blocked ? null : { x: beyond.x, y: pos.y, z: beyond.z };
  }
  return null;
}

/** True when the ground just ahead falls away — the runner is at a roof edge. */
export function edgeAhead(groundAt: (x: number, z: number, y: number) => number, pos: Vec3, dir: Vec2, radius: number): boolean {
  const probe = ahead(pos, dir, radius + 0.35);
  return pos.y - groundAt(probe.x, probe.z, pos.y) >= PARKOUR.edgeDrop;
}

/** Distance from `pos` to the far side of `box` measured along `dir` (axis-aligned dirs work best). */
function depthAlong(box: Box3, pos: Vec3, dir: Vec2): number {
  const far = (lo: number, hi: number, p: number, d: number): number => (d > 0 ? hi - p : d < 0 ? p - lo : 0);
  const dx = Math.abs(dir.x) > 1e-3 ? far(box.min.x, box.max.x, pos.x, dir.x) / Math.abs(dir.x) : Infinity;
  const dz = Math.abs(dir.z) > 1e-3 ? far(box.min.z, box.max.z, pos.z, dir.z) / Math.abs(dir.z) : Infinity;
  return Math.min(dx, dz);
}

/** Position along a vault or leap-strike arc at progress t ∈ [0, 1]. */
export function arcPoint(from: Vec3, to: Vec3, t: number, lift: number): Vec3 {
  const fall = to.y < from.y ? t * t : t;
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * fall + lift * Math.sin(Math.PI * t),
    z: from.z + (to.z - from.z) * t,
  };
}
