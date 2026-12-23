// The line where the walkable city stops, as data: short runs that step in and out as plots do. Agra had no city wall
// (four eyewitnesses), so nothing here reads as one: garden walls between the tall blank-backed houses of merchants.
import type { BoxSpec } from '../fortLayout';
import { house, OUTWARD, type House } from './types';

export type EdgeSide = 'n' | 'w' | 's';
const STYLES = ['plaster', 'sandstone', 'brick', 'plaster'] as const;

export interface Run {
  /** Where the face stands, across the edge (z on the north and south sides, x on the west). */
  readonly at: number;
  /** Its two ends along the edge, low then high. */
  readonly from: number;
  readonly to: number;
  readonly h: number;
  /** Depth of a merchant's house standing here; a garden wall when left out. */
  readonly deep?: number;
}

const NORTH: readonly Run[] = [
  { at: 136, from: -186, to: -157, h: 4.6 }, { at: 133, from: -157, to: -146, h: 10.6, deep: 13 }, { at: 137.4, from: -146, to: -136.5, h: 4.4 },
  { at: 134.8, from: -136.5, to: -122, h: 11.6, deep: 15 }, { at: 138.4, from: -122, to: -108.6, h: 4.2 }, { at: 133.6, from: -108.6, to: -97, h: 10, deep: 12 },
  { at: 136.4, from: -97, to: -85.4, h: 12.2, deep: 11 }, { at: 138.6, from: -85.4, to: -72.5, h: 4.6 }, { at: 135.4, from: -72.5, to: -62, h: 10.8, deep: 14 },
  { at: 134.4, from: -54, to: -45.6, h: 9.8, deep: 12 }, { at: 139.4, from: -45.6, to: -34, h: 4.2 }, { at: 133.4, from: -34, to: -24, h: 11.8, deep: 15 },
  { at: 136.6, from: -24, to: -12.6, h: 9.8, deep: 11 }, { at: 138.4, from: -12.6, to: -0.4, h: 4.6 }, { at: 136, from: -0.4, to: 10.6, h: 12, deep: 13 },
  { at: 139, from: 10.6, to: 21.4, h: 4.4 }, { at: 136, from: 21.4, to: 29.5, h: 10.4, deep: 14 }, { at: 139.2, from: 29.5, to: 43, h: 4 },
  { at: 136.4, from: 43, to: 57.6, h: 11, deep: 12 }, { at: 139.6, from: 57.6, to: 74, h: 3.8 }, { at: 135.2, from: 74, to: 87, h: 9.2, deep: 11 }, { at: 138.2, from: 87, to: 100.4, h: 3.5 },
];
/** Behind the garden and the cloth market: orchards, a farm, and the house that closes the market's west lane. */
const WEST: readonly Run[] = [
  { at: 98.6, from: 38, to: 57, h: 3.4 }, { at: 101.2, from: 57, to: 70.4, h: 10.6, deep: 12 }, { at: 103.4, from: 70.4, to: 82, h: 8.8, deep: 10 },
  { at: 102.4, from: 82, to: 98, h: 3.6 }, { at: 99.8, from: 98, to: 111, h: 8.8, deep: 11 }, { at: 100.4, from: 111, to: 138.2, h: 3.6 },
];
const SOUTH: readonly Run[] = [
  { at: -127.4, from: 52, to: 66, h: 3.2 }, { at: -124.4, from: 36, to: 52, h: 3.5 }, { at: -117.4, from: 23, to: 36, h: 9.8, deep: 13 }, { at: -121.8, from: 9, to: 23, h: 3.8 },
  { at: -118.8, from: -2, to: 9, h: 11.2, deep: 12 }, { at: -122.4, from: -12, to: -2, h: 4.2 }, { at: -119.4, from: -22, to: -12, h: 10, deep: 14 }, { at: -124.6, from: -36, to: -22, h: 3.9 },
  { at: -118.6, from: -49.6, to: -36, h: 11.6, deep: 12 }, { at: -122.8, from: -64, to: -49.6, h: 4 },
];
export const EDGE_RUNS: readonly (readonly [EdgeSide, readonly Run[]])[] = [['n', NORTH], ['w', WEST], ['s', SOUTH]];

/** A box in the frame of one side: along it, then `v0` to `v1` metres beyond the line `at`. */
export function strip(side: EdgeSide, from: number, to: number, at: number, v0: number, v1: number, y0: number, y1: number): BoxSpec {
  const n = OUTWARD[side];
  const [a, b] = [at + (n.x + n.z) * v0, at + (n.x + n.z) * v1];
  const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
  return n.x !== 0 ? [lo, y0, from, hi, y1, to] : [from, y0, lo, to, y1, hi];
}

/** The merchants' houses on the line, as houses: whoever stands against one shares its wall. */
export const LOFTY: readonly House[] = EDGE_RUNS.flatMap(([side, runs]) => runs.flatMap((r, i): House[] => {
  if (!r.deep) return [];
  const [x0, , z0, x1, , z1] = strip(side, r.from, r.to, r.at, 0, r.deep, 0, r.h);
  return [house(`edge-${side}${i}`, [x0, z0, x1, z1], r.h, STYLES[(i * 5 + side.charCodeAt(0)) % STYLES.length])];
}));
