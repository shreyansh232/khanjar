// Paths the body takes between holds: a plain smooth move, pulling up onto (or lowering off) the
// chhajja around its lip, and the mantle over the parapet. Pure curves, unit-tested.
import { Vector3 } from 'three';
import { SHELF_TOP, bodyOutOf } from '../world/ledgeRows';
import { facePoint, type LedgeFace, uOf } from '../world/ledges';

export function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Progress of `t` through the window [from, to]. */
export function ramp(t: number, from: number, to: number): number {
  return smooth((t - from) / (to - from));
}

/** Whether a move between two feet positions crosses the chhajja's level (and so must clear its lip). */
export function crossesShelf(face: LedgeFace, fromY: number, toY: number): boolean {
  const top = SHELF_TOP - 0.05;
  return face.rows[0].shelf && (fromY < top) !== (toY < top);
}

/** Body (feet) position at progress t of a move from `from` to `to`; around the shelf's lip when `cross`. */
export function bodyPath(face: LedgeFace, from: Vector3, to: Vector3, t: number, cross: boolean): Vector3 {
  if (!cross) return from.clone().lerp(to, smooth(t));
  const fromOut = outOf(face, from);
  const toOut = outOf(face, to);
  // Out beyond the slab's lip, up (or down) past it, then in to the new hold.
  const outward = Math.max(fromOut, toOut, bodyOutOf(face.rows[0]));
  const out = t < 0.5
    ? fromOut + (outward - fromOut) * ramp(t, 0, 0.25)
    : outward + (toOut - outward) * ramp(t, 0.7, 1);
  const u = uOf(face, from) + (uOf(face, to) - uOf(face, from)) * smooth(t);
  const y = from.y + (to.y - from.y) * ramp(t, 0.2, 0.75);
  const p = facePoint(face, u, y, out);
  return new Vector3(p.x, p.y, p.z);
}

function outOf(face: LedgeFace, p: Vector3): number {
  return (p.x - face.origin.x) * face.normal.x + (p.z - face.origin.z) * face.normal.z;
}

/** Feet must clear the parapet (a 0.2 m band plus 0.12 m merlons) by this much while going over. */
const PARAPET_CLEARANCE = 0.4;
/** He stands on the roof this far in from the wall's face, m. */
export const ROOF_INSET = 0.7;

/**
 * Mantle over the parapet: pull straight up until the soles clear it, swing in over it, then settle
 * onto the roof. `t` runs 0 → 1.
 */
export function mantlePath(face: LedgeFace, u: number, t: number): Vector3 {
  const row = face.rows[face.rows.length - 1];
  const outside = bodyOutOf(row);
  const rise = ramp(t, 0, 0.5);
  const over = ramp(t, 0.4, 0.8);
  const settle = ramp(t, 0.65, 1);
  const y = row.feet + (face.top + PARAPET_CLEARANCE - row.feet) * rise - PARAPET_CLEARANCE * settle;
  const p = facePoint(face, u, y, outside + (-ROOF_INSET - outside) * over);
  return new Vector3(p.x, p.y, p.z);
}

/** Top of the parapet band, where the hands grip while mantling. */
export const PARAPET_GRIP = { rise: 0.2, out: -0.1 } as const;
