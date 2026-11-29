// Climb routes: the only places a wall can be climbed. Each is a vertical line of
// handholds (stone corbels on a timber post) near a building corner. The visuals
// (climbRouteMeshes.ts) and the player's grab logic both read this list.
import { BUILDINGS, type BuildingSpec } from './layout';

export interface ClimbRoute {
  readonly buildingId: string;
  /** Point on the wall face at the route's centre line. */
  readonly x: number;
  readonly z: number;
  /** Outward face normal (axis-aligned). */
  readonly normal: { readonly x: number; readonly z: number };
  /** Roof height — where the route ends in a mantle. */
  readonly top: number;
}

/** Hands reach the first hold from the ground; later holds sit this far apart, m. */
export const FIRST_HOLD = 1.9;
export const HOLD_SPACING = 0.9;
/** Routes sit this far in from the building corner, m. */
const CORNER_INSET = 0.9;
/** Faces on the block's outer edge look onto the invisible bounds — nobody climbs them. */
const OUTER = { x: 28, z: 40 };
/** A body further than this from the wall plane is not touching the route, m. */
const MAX_PLANE_GAP = 1.2;

interface Face {
  normal: { x: number; z: number };
  /** Fixed coordinate of the face plane and the span along it. */
  plane: number;
  from: number;
  to: number;
}

function facesOf(b: BuildingSpec): Face[] {
  const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
  return [
    { normal: { x: -1, z: 0 }, plane: x0, from: z0, to: z1 },
    { normal: { x: 1, z: 0 }, plane: x1, from: z0, to: z1 },
    { normal: { x: 0, z: -1 }, plane: z0, from: x0, to: x1 },
    { normal: { x: 0, z: 1 }, plane: z1, from: x0, to: x1 },
  ].filter((f) => !isOuter(f));
}

function isOuter(f: Face): boolean {
  return f.normal.x !== 0 ? Math.abs(f.plane) >= OUTER.x : Math.abs(f.plane) >= OUTER.z;
}

/** Street-facing faces get a route at both corners; alley faces at one (picked by a stable hash). */
function routesOn(b: BuildingSpec, f: Face, index: number): ClimbRoute[] {
  const onStreet = f.normal.x !== 0 ? Math.abs(f.plane) <= 4.01 : Math.abs(f.plane) <= 3.01;
  const corners = [f.from + CORNER_INSET, f.to - CORNER_INSET];
  const picked = onStreet ? corners : [corners[(b.id.charCodeAt(2) + index) % 2]];
  return picked.map((along) => ({
    buildingId: b.id,
    x: f.normal.x !== 0 ? f.plane : along,
    z: f.normal.x !== 0 ? along : f.plane,
    normal: f.normal,
    top: b.h,
  }));
}

export const CLIMB_ROUTES: readonly ClimbRoute[] = BUILDINGS.flatMap((b) =>
  facesOf(b).flatMap((f, i) => routesOn(b, f, i)),
);

/** Hand heights of every hold on a route, bottom to top (the roof edge is the last hold). */
export function holdHeights(route: ClimbRoute): number[] {
  const heights: number[] = [];
  for (let y = FIRST_HOLD; y < route.top - 0.3; y += HOLD_SPACING) heights.push(y);
  return heights;
}

/**
 * The route on building `buildingId`'s face with `normal` whose centre line is within
 * `reach` of `pos` along the wall, or null.
 */
export function routeNear(
  buildingId: string, normal: { x: number; z: number }, pos: { x: number; z: number }, reach: number,
): ClimbRoute | null {
  let best: ClimbRoute | null = null;
  let bestGap = reach;
  for (const r of CLIMB_ROUTES) {
    if (r.buildingId !== buildingId || r.normal.x !== normal.x || r.normal.z !== normal.z) continue;
    const gap = normal.x !== 0 ? Math.abs(pos.z - r.z) : Math.abs(pos.x - r.x);
    const fromPlane = normal.x !== 0 ? Math.abs(pos.x - r.x) : Math.abs(pos.z - r.z);
    if (gap <= bestGap && fromPlane <= MAX_PLANE_GAP) {
      best = r;
      bestGap = gap;
    }
  }
  return best;
}
