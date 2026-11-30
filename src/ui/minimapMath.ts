// Pure geometry for the mini-map: which colliders become footprints, how the world maps onto a map that
// turns with the camera, and where an off-map marker pins to the rim. N is world +Z; the map's up is the
// camera's forward.
import type { Box3 } from 'three';

/** A footprint rectangle on the ground plane and how tall the thing is. */
export interface Footprint {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  height: number;
}

export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

/** Things lower than this (rugs, kerbs) and tags that are not architecture never show on the map. */
const MIN_HEIGHT = 1.8;
const HIDDEN_TAGS: ReadonlySet<string> = new Set(['bounds', 'plank']);

export function footprintsOf(colliders: readonly { box: Box3; tag?: string }[]): Footprint[] {
  return colliders
    .filter(({ box, tag }) => !(tag && HIDDEN_TAGS.has(tag)) && box.max.y >= MIN_HEIGHT)
    .map(({ box }) => ({ x0: box.min.x, z0: box.min.z, x1: box.max.x, z1: box.max.z, height: box.max.y }));
}

export function boundsOf(footprints: readonly Footprint[], margin: number): Bounds {
  const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const f of footprints) {
    b.minX = Math.min(b.minX, f.x0);
    b.maxX = Math.max(b.maxX, f.x1);
    b.minZ = Math.min(b.minZ, f.z0);
    b.maxZ = Math.max(b.maxZ, f.z1);
  }
  if (!Number.isFinite(b.minX)) return { minX: -margin, maxX: margin, minZ: -margin, maxZ: margin };
  return { minX: b.minX - margin, maxX: b.maxX + margin, minZ: b.minZ - margin, maxZ: b.maxZ + margin };
}

/**
 * Map offset in pixels (x right, y down) of the world offset (dx, dz) from the map's centre, with the camera
 * looking along `yaw` (0 faces +Z) and `scale` pixels per metre.
 */
export function toMap(dx: number, dz: number, yaw: number, scale: number): { x: number; y: number } {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { x: (-c * dx + s * dz) * scale, y: -(s * dx + c * dz) * scale };
}

/** Pins (x, y) to the circle of `radius` when it lies outside it. */
export function pinToRim(x: number, y: number, radius: number): { x: number; y: number; outside: boolean } {
  const d = Math.hypot(x, y);
  if (d <= radius) return { x, y, outside: false };
  return { x: (x / d) * radius, y: (y / d) * radius, outside: true };
}

/** Angle from map-up, clockwise, of something facing `facing` (yaw) while the camera looks along `yaw`. */
export function mapAngle(yaw: number, facing: number): number {
  return yaw - facing;
}
