// Single source of truth for the bazaar block's geometry and routes.
// Units are metres, Y is up, ground is y = 0. Main street runs north-south along
// x = 0 (x in [-4, 4]); a cross lane runs east-west along z = 0 (z in [-3, 3]).
// Two rows of buildings sit on each side, separated by 2 m alleys that can be jumped.

import { CITY } from './agra/sites';

export type Vec2 = readonly [x: number, z: number];

export type BuildingStyle = 'sandstone' | 'plaster' | 'brick';

export interface BuildingSpec {
  readonly id: string;
  /** Centre of the footprint. */
  readonly x: number;
  readonly z: number;
  /** Footprint size along X and Z. */
  readonly w: number;
  readonly d: number;
  /** Roof height. */
  readonly h: number;
  readonly style: BuildingStyle;
  /** Where something is built against its climbable wall, so that it has no handholds: from, to along the wall (world X or Z). */
  readonly bare?: readonly [from: number, to: number];
}

/** Wooden planks spanning streets at roof height — the rooftop escape route. */
export interface PlankSpec {
  readonly from: Vec2;
  readonly to: Vec2;
  readonly y: number;
}

const ROW_Z: ReadonlyArray<readonly [centre: number, depth: number]> = [
  [-34, 12], [-20, 12], [-7.5, 9], [7.5, 9], [20, 12], [34, 12],
];
const COLUMNS: ReadonlyArray<readonly [centre: number, width: number]> = [
  [-22, 12], [-9, 10], [9, 10], [22, 12],
];
// Heights per [column][row]; neighbours across a 2 m alley stay within 1.5 m so jumps work.
const HEIGHTS = [
  [7, 8, 7.5, 7, 8, 7],
  [6, 7, 6.5, 6, 7, 6.5],
  [6.5, 7, 6, 6.5, 7, 6],
  [7, 8, 7, 7, 8, 7],
];
const STYLES: readonly BuildingStyle[] = ['sandstone', 'plaster', 'brick'];

const BAZAAR: readonly BuildingSpec[] = COLUMNS.flatMap(([x, w], c) =>
  ROW_Z.map(([z, d], r) => ({
    id: `b${c}${r}`,
    x, z, w, d,
    h: HEIGHTS[c][r],
    style: STYLES[(c + r) % STYLES.length],
  })),
);

/**
 * The fort road: the cross lane runs on west out of the bazaar, between two blocks of houses, to an open
 * maidan before the fort gate (see fortLayout.ts). Rows face the road (a lane, so climbable) and back onto
 * each other across 2 m alleys; heights stay within reach of the bazaar roofs next door.
 */
const ROAD_COLUMNS: ReadonlyArray<readonly [centre: number, width: number]> = [[-36, 12], [-50, 12]];
const ROAD_ROWS: ReadonlyArray<readonly [centre: number, depth: number]> = [[-23, 12], [-9, 12], [9, 12], [23, 12]];
const ROAD_HEIGHTS = [
  [7.5, 7, 7, 7.5],
  [7, 6.5, 6.5, 7],
];
const ROAD_HOUSES: readonly BuildingSpec[] = ROAD_COLUMNS.flatMap(([x, w], c) =>
  ROAD_ROWS.map(([z, d], r) => ({
    id: `w${c}${r}`,
    x, z, w, d,
    h: ROAD_HEIGHTS[c][r],
    style: STYLES[(c + r + 1) % STYLES.length],
  })),
);

export const BUILDINGS: readonly BuildingSpec[] = [...BAZAAR, ...ROAD_HOUSES];

/** Planks over the main street and the east cross lane link the roofs. */
export const PLANKS: readonly PlankSpec[] = [
  { from: [-4, -20], to: [4, -20], y: 7 },
  { from: [-4, 20], to: [4, 20], y: 7 },
  { from: [22, -3], to: [22, 3], y: 7 },
];

/**
 * How far the walkable world reaches (`west` is the low end of x, `east` the high end). What stops the player there is
 * drawn: the river, garden walls, ravines and a thorn fence (agra/edges.ts, agra/river.ts).
 */
export const WORLD_BOUNDS = { west: CITY[0], east: CITY[2], north: CITY[3], south: CITY[1] } as const;

export const PLAYER_SPAWN: Vec2 = [0, -38];

/** The target (a marble contractor) walks this loop forever. */
export const TARGET_ROUTE: readonly Vec2[] = [
  [-1, 30], [-1, 1], [-14, 0], [-26, 0], [-14, 1], [1, 0], [2, -16], [1, 10],
];

/** Guards walk these polylines back and forth. */
export const GUARD_ROUTES: readonly (readonly Vec2[])[] = [
  [[-2.5, -24], [-2.5, 24]],
  [[2.5, 24], [2.5, -1], [26, -1]],
  [[-26, 1.5], [-6, 1.5]],
];

/** Civilians wander between points on these paths (both directions). */
export const CROWD_PATHS: readonly (readonly Vec2[])[] = [
  [[-2, -38], [-2, -3], [-2, 38]],
  [[2, 38], [2, 3], [2, -38]],
  [[-68, -1], [28, -1]],
  [[28, 1], [-68, 1]],
  [[0, -30], [-1, -10], [1, 10], [0, 30]],
];

/** Market stalls line the main street edges; props should leave the centre clear. */
export const STALLS: readonly Vec2[] = [
  [-3.2, -30], [-3.2, -24], [-3.2, -12], [3.2, -28], [3.2, -16], [3.2, -8],
  [-3.2, 10], [-3.2, 16], [3.2, 12], [3.2, 26], [-3.2, 30], [3.2, 34],
];

/** Safehouse roof — reaching it after the kill completes the mission. */
export const SAFEHOUSE = { x: 22, z: 34, radius: 3, y: 7 } as const;
