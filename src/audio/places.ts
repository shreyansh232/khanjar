// Where the city's lasting sounds come from. Positions only; what plays there is in emitters.ts and ambience.ts.
import type { Point } from '../core/events';
import { CULVERT, FORT_BOUNDS } from '../world/fortLayout';
import { FORT_PLAN } from '../world/fortPlan';
import { SAFEHOUSE } from '../world/layout';

/** The middle of the palace court. */
export const FOUNTAIN: Point = { x: -143.5, y: 1.6, z: 0 };
/** Water runs under the south wall through the drain, and on toward the river. */
export const DRAIN: Point = { x: CULVERT.x, y: 0.2, z: FORT_BOUNDS.south };
/** The pigeon loft over the bazaar. */
export const LOFT: Point = { x: SAFEHOUSE.x + 1.6, y: SAFEHOUSE.y + 1.4, z: SAFEHOUSE.z + 1.4 };
/** A coppersmith at the back of the brass stalls. */
export const SMITH: Point = { x: -12, y: 1, z: 16 };
/** Beyond the roofs: a temple to the north-west and the great mosque to the west; only ever heard from far off. */
export const TEMPLE: Point = { x: -40, y: 14, z: 120 };
export const MOSQUE: Point = { x: -70, y: 30, z: -110 };

/** 0 outside the walls to 1 inside the fort: the bazaar's noise gives way to the garrison's. */
export function insideFort(x: number, z: number): number {
  const { east, west, north, south } = FORT_BOUNDS;
  if (z > north + 4 || z < south - 4 || x < west - 4) return 0;
  return Math.min(1, Math.max(0, (east + 6 - x) / 12));
}

/** 0..1: how near the bazaar is, along the road from the fort. */
export function nearBazaar(x: number, z: number): number {
  const beyond = Math.max(0, -28 - x, x - 30, Math.abs(z) - 44);
  return Math.exp(-beyond / 16);
}

/** Mukund's counting-room: it goes quiet when Arman steps in. */
export function inDaftar({ x, y, z }: Point): boolean {
  const [x0, y0, z0, x1, y1, z1] = FORT_PLAN.daftar.room;
  return x > x0 && x < x1 && y > y0 - 0.5 && y < y1 && z > z0 && z < z1;
}
