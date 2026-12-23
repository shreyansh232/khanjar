// What each side of a new house looks out on. Unlike the bazaar's detached blocks these houses share walls and wrap
// round courts, so a side is reduced to its longest open run before it is dressed or given handholds.
import type { Face, FaceKind } from '../faces';
import { BUILDINGS, type BuildingSpec } from '../layout';
import { faceOf } from './cityKit';
import { AGRA_HOUSES } from './districts';
import { COVERED_WAYS } from './coveredWays';
import { LOFTY } from './edgeLine';
import { hashSeed } from '../rand';
import { OUTWARD, SIDES, type House, type Side } from './types';

/** Shorter open runs than this are left blank. */
const MIN_RUN = 2.2;
/** Neighbours nearer than this share a wall. */
const TOUCHING = 0.05;
const ALLEY = 2.5;
/** Room enough in front for a balcony, and wall enough to climb past it. */
const STREET = 4.5;
const BALCONY_WALL = 5.4;

export interface OpenSide extends Face {
  readonly side: Side;
}

type Run = readonly [from: number, to: number];

/** The house reduced to the stretch `run` (world coordinate) along `side`. */
function slice(b: BuildingSpec, side: Side, [from, to]: Run): BuildingSpec {
  const [at, size] = [(from + to) / 2, to - from];
  return OUTWARD[side].x !== 0 ? { ...b, z: at, d: size } : { ...b, x: at, w: size };
}

function longestOpenRun(full: Run, walls: Run[]): Run {
  let open: Run[] = [full];
  for (const [a, b] of walls) {
    open = open.flatMap(([from, to]): Run[] => (b <= from || a >= to ? [[from, to]] : [[from, a], [b, to]]));
  }
  return open.reduce((best, run) => (run[1] - run[0] > best[1] - best[0] ? run : best), [0, 0] as Run);
}

/** Neighbours in front of a side: how far off, and which stretch of it they cover. */
function neighbours(b: BuildingSpec, side: Side): { gap: number; covers: Run }[] {
  const n = OUTWARD[side];
  return [...BUILDINGS, ...AGRA_HOUSES, ...LOFTY].flatMap((o) => {
    if (o.id === b.id) return [];
    const [gap, at, half] = n.x !== 0
      ? [n.x * (o.x - b.x) - (o.w + b.w) / 2, o.z, o.d / 2]
      : [n.z * (o.z - b.z) - (o.d + b.d) / 2, o.x, o.w / 2];
    return gap > -TOUCHING ? [{ gap, covers: [at - half, at + half] as Run }] : [];
  });
}

/** Stretches of a side that a room built across the lane hides. */
function roomsAgainst(b: BuildingSpec, side: Side): Run[] {
  const n = OUTWARD[side];
  return COVERED_WAYS.flatMap(({ rect: [x0, z0, x1, z1] }): Run[] => {
    const line = n.x !== 0 ? b.x + (n.x * b.w) / 2 : b.z + (n.z * b.d) / 2;
    const near = n.x !== 0 ? (n.x > 0 ? x0 : x1) : n.z > 0 ? z0 : z1;
    return Math.abs(line - near) < TOUCHING ? [n.x !== 0 ? [z0, z1] : [x0, x1]] : [];
  });
}

function kindOf(id: string, side: Side, gap: number, width: number): FaceKind {
  if (gap <= ALLEY) return 'alley';
  return gap >= STREET && width >= BALCONY_WALL && hashSeed(`${id}:${side}:balcony`) % 5 < 3 ? 'street' : 'lane';
}

export function houseFaces(b: House): OpenSide[] {
  return SIDES.flatMap((side) => {
    if (b.own.includes(side)) return [];
    const across = OUTWARD[side].x !== 0;
    const full: Run = across ? [b.z - b.d / 2, b.z + b.d / 2] : [b.x - b.w / 2, b.x + b.w / 2];
    const near = neighbours(b, side);
    const run = longestOpenRun(full, [...near.filter((o) => o.gap < TOUCHING).map((o) => o.covers), ...roomsAgainst(b, side)]);
    if (run[1] - run[0] < MIN_RUN) return [];
    const facing = near.filter((o) => o.gap >= TOUCHING && o.covers[0] < run[1] && o.covers[1] > run[0]);
    const gap = Math.min(Infinity, ...facing.map((o) => o.gap));
    return [{ ...faceOf(slice(b, side, run), side, kindOf(b.id, side, gap, run[1] - run[0])), side }];
  });
}
