// Pure parkour sensing on the box world: what is just ahead of the runner —
// a wall to scramble up, something low to vault, or a roof edge to leap from.
import type { Box3 } from 'three';
import type { Collider } from '../core/collision';
import type { Vec2 } from './locomotion';

export const PARKOUR = {
  /** How far ahead (from the body's edge) the runner looks for walls and obstacles, m. */
  probe: 0.6,
  /** Everything a vault can cross or land beside is within this far of the runner, m. */
  senseRadius: 4.5,
  /** Obstacles whose top is between these heights above the feet are vaulted. */
  vaultMin: 0.45,
  vaultMax: 1.35,
  /** Props up to this high are scrambled onto (stalls against a facade), m, taking mountTime. */
  mountMax: 2.6,
  mountTime: 0.8,
  /** Obstacles deeper than this are climbed onto instead of vaulted, m. */
  vaultMaxDepth: 2.6,
  vaultTime: 0.42,
  /** A roof edge counts once the ground just ahead drops by at least this much, m. */
  edgeDrop: 1.2,
  /** Free-run leap off an edge: forward speed and launch speed, m/s. */
  leapSpeed: 6.8,
  leapLift: 8.4,
  /** Free-run down off an edge: a step out, not a leap, m/s. */
  hopSpeed: 3.2,
  hopLift: 1.5,
} as const;

/** The fort wall-walk's merlons (see world/fort.ts KANGURA): a gap between them every this far along the wall, m. */
const CRENEL_SPACING = 0.9;

/**
 * Where along a wall a climber may go over its parapet: the fort's battlements have merlons (no colliders) every
 * 0.9 m, so he is moved to the nearest gap between them; plain house parapets are open everywhere.
 */
export function crenelGap(face: { buildingId: string; width: number }, u: number): number {
  if (!face.buildingId.startsWith('fw')) return u;
  const k = Math.round((u + face.width / 2) / CRENEL_SPACING);
  return -face.width / 2 + k * CRENEL_SPACING;
}

export interface Vec3 { x: number; y: number; z: number }

/** Point `distance` ahead of `pos` along `dir`. */
function ahead(pos: Vec3, dir: Vec2, distance: number): Vec2 {
  return { x: pos.x + dir.x * distance, z: pos.z + dir.z * distance };
}

function containsXZ(box: Box3, p: Vec2): boolean {
  return p.x > box.min.x && p.x < box.max.x && p.z > box.min.z && p.z < box.max.z;
}

/** True when the probe line `distance` ahead, across the body's width, enters `box`. */
function bodyWidthHits(box: Box3, pos: Vec3, dir: Vec2, distance: number, radius: number): boolean {
  const p = ahead(pos, dir, distance);
  const side = { x: -dir.z * radius * 0.9, z: dir.x * radius * 0.9 };
  return [p, { x: p.x + side.x, z: p.z + side.z }, { x: p.x - side.x, z: p.z - side.z }].some((q) => containsXZ(box, q));
}

/** The climbable wall directly ahead whose face rises above the feet, if any. */
export function wallAhead(colliders: readonly Collider[], pos: Vec3, dir: Vec2, radius: number): Collider | null {
  for (const c of colliders) {
    if (!c.climbable || c.box.max.y <= pos.y + PARKOUR.vaultMax) continue;
    if (bodyWidthHits(c.box, pos, dir, radius + PARKOUR.probe, radius)) return c;
  }
  return null;
}

/**
 * Where a vault over the low obstacle ahead lands, or null: feet on the far side, or on top when
 * it is too long to clear (a cart taken lengthwise) or backs onto a wall. Only non-climbable props
 * (stalls, carts, goods) are vaulted; buildings are climbed.
 */
export function vaultLanding(colliders: readonly Collider[], pos: Vec3, dir: Vec2, radius: number): Vec3 | null {
  for (const c of colliders) {
    if (c.climbable || !bodyWidthHits(c.box, pos, dir, radius + PARKOUR.probe, radius)) continue;
    const rise = c.box.max.y - pos.y;
    if (rise < PARKOUR.vaultMin || rise > PARKOUR.vaultMax) continue;
    const depth = depthAlong(c.box, pos, dir, radius);
    const beyond = ahead(pos, dir, depth + radius * 2 + 0.25);
    const blocked = colliders.some((o) => o !== c && containsXZ(o.box, beyond) && o.box.max.y > pos.y + 0.3);
    if (depth <= PARKOUR.vaultMaxDepth && !blocked) return { x: beyond.x, y: pos.y, z: beyond.z };
    // Too long to clear, or a wall right behind it (goods piled against a house): hop up onto it.
    const onTop = ahead(pos, dir, Math.min(depth * 0.5, radius + PARKOUR.probe));
    return { x: onTop.x, y: c.box.max.y, z: onTop.z };
  }
  return null;
}

/**
 * Where scrambling onto the tall prop ahead (a stall against a facade) lands: on top, over its middle.
 * Null when nothing in reach is between vaulting height and `mountMax`.
 */
export function mountLanding(colliders: readonly Collider[], pos: Vec3, dir: Vec2, radius: number): Vec3 | null {
  for (const c of colliders) {
    if (c.climbable || !bodyWidthHits(c.box, pos, dir, radius + PARKOUR.probe, radius)) continue;
    const rise = c.box.max.y - pos.y;
    if (rise <= PARKOUR.vaultMax || rise > PARKOUR.mountMax) continue;
    const onTop = ahead(pos, dir, Math.min(depthAlong(c.box, pos, dir, radius) * 0.5, radius + PARKOUR.probe + 0.2));
    return { x: onTop.x, y: c.box.max.y, z: onTop.z };
  }
  return null;
}

/** True when the ground just ahead falls away — the runner is at a roof edge. */
export function edgeAhead(groundAt: (x: number, z: number, y: number) => number, pos: Vec3, dir: Vec2, radius: number): boolean {
  const probe = ahead(pos, dir, radius + 0.35);
  return pos.y - groundAt(probe.x, probe.z, pos.y) >= PARKOUR.edgeDrop;
}

/**
 * Distance from `pos` to the far side of `box` measured along `dir` (axis-aligned dirs work best). A box he only brushes
 * with a shoulder lies beside his line: it is then as wide as his body, or its far side would seem to be behind him.
 */
function depthAlong(box: Box3, pos: Vec3, dir: Vec2, radius: number): number {
  const beside = (lo: number, hi: number, p: number, d: number): boolean => (p < lo && d <= 0) || (p > hi && d >= 0);
  const wide = beside(box.min.x, box.max.x, pos.x, dir.x) || beside(box.min.z, box.max.z, pos.z, dir.z) ? radius : 0;
  const far = (lo: number, hi: number, p: number, d: number): number => (d > 0 ? hi + wide - p : d < 0 ? p - lo + wide : 0);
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
