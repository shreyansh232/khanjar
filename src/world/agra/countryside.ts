// The land round Agra in December, from the last houses to the haze: small fields of every shape cut by low banks, green
// wheat, yellow mustard, ploughed earth and stubble, cart tracks, mango groves, tanks and mud hamlets. Pure layout: which
// corner lies where and what grows there. fields.ts draws it.
import type { Vec2 } from '../layout';
import { createRng, range } from '../rand';
import { noise } from './noise';
import { inland } from './river';
import { TRACKS } from './roads';
import { CITY } from './sites';
import { builtUp, inEstate } from './suburbs';
import type { Rect } from './types';

export type Crop = 'wheat' | 'mustard' | 'plough' | 'stubble' | 'fallow' | 'greens';
export interface Field {
  /** Corners in order round it, already drawn in from the banks. */
  readonly corners: readonly Vec2[];
  readonly crop: Crop;
}

const SOWN: readonly Crop[] = ['wheat', 'mustard', 'plough', 'wheat', 'stubble', 'mustard', 'greens', 'fallow', 'wheat', 'plough'];
/** Half the width of a bank between two fields. */
const BANK = 0.55;

/** Fields over `area`, about `size` metres across, no two alike; `open` says where nothing may be sown. */
export function patchwork([x0, z0, x1, z1]: Rect, size: number, seed: number, open: (x: number, z: number, margin: number) => boolean): Field[] {
  const rng = createRng(seed);
  const [cols, rows] = [Math.round((x1 - x0) / size), Math.round((z1 - z0) / size)];
  const lattice = Array.from({ length: (cols + 1) * (rows + 1) }, (_, k): Vec2 => {
    const [i, j] = [k % (cols + 1), Math.floor(k / (cols + 1))];
    // Every other row is shifted, so banks do not run on through the whole plain.
    const shift = i > 0 && i < cols && j % 2 ? size * 0.38 : 0;
    const wander = (edge: boolean): number => (edge ? 0 : range(rng, -0.24, 0.24) * size);
    return [x0 + ((x1 - x0) * i) / cols + shift + wander(i === 0 || i === cols), z0 + ((z1 - z0) * j) / rows + wander(j === 0 || j === rows)];
  });
  const fields: Field[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i;
    const corners = drawnIn([lattice[a], lattice[a + cols + 1], lattice[a + cols + 2], lattice[a + 1]]);
    const crop = SOWN[Math.floor(rng() * SOWN.length)];
    if (!corners.some(([x, z]) => open(x, z, 1)) && !open(...middle(corners), size * 0.4)) fields.push({ corners, crop });
  }
  return fields;
}

export function middle(corners: readonly Vec2[]): Vec2 {
  return [corners.reduce((s, c) => s + c[0], 0) / corners.length, corners.reduce((s, c) => s + c[1], 0) / corners.length];
}

function drawnIn(corners: readonly Vec2[]): Vec2[] {
  const [mx, mz] = middle(corners);
  return corners.map(([x, z]) => {
    const d = Math.hypot(x - mx, z - mz);
    const k = (d - BANK * 1.6) / d;
    return [mx + (x - mx) * k, mz + (z - mz) * k];
  });
}

export interface Hamlet { readonly at: Vec2; readonly huts: number; readonly tank: boolean }
export const HAMLETS: readonly Hamlet[] = [
  { at: [140, -62], huts: 9, tank: true }, { at: [214, 62], huts: 8, tank: false }, { at: [112, -172], huts: 8, tank: true }, { at: [20, -262], huts: 7, tank: false },
  { at: [150, 206], huts: 9, tank: true },  { at: [196, 138], huts: 6, tank: true }, { at: [-20, 262], huts: 6, tank: false },
];
const HAMLET_REACH = 15;

function nearTrack(x: number, z: number, margin: number): boolean {
  return TRACKS.some(({ points, width }) => points.some((b, i) => {
    if (i === 0) return false;
    const a = points[i - 1];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < width / 2 + margin;
  }));
}

const inHamlet = (x: number, z: number, margin: number): boolean => HAMLETS.some(({ at }) => Math.hypot(x - at[0], z - at[1]) < HAMLET_REACH + margin);
/** The plots right behind the city's edge, with their houses and yards. */
const nearEdge = (x: number, z: number, margin: number): boolean => (z > CITY[3] - margin && z < CITY[3] + 17 + margin && x < CITY[2] + 6) || (x > CITY[2] - margin && x < CITY[2] + 17 + margin && z > 38 && z < 140)
  || (z < CITY[1] + 8 + margin && z > CITY[1] - 6 - margin && x < 40 && x > -66);
const taken = (x: number, z: number, margin: number): boolean =>
  nearTrack(x, z, margin) || inHamlet(x, z, margin) || inland(x, z) < 16 + margin || inEstate(x, z, margin) || builtUp(x, z) > 0.25 || nearEdge(x, z, margin);

/** The city itself, its edge plots and the ravines. */
const inCity = (x: number, z: number, margin: number): boolean => x < CITY[2] + 4 + margin && z > CITY[1] - 2 - margin && z < CITY[3] + 2 + margin || (x < -58 + margin && z > -148 - margin && z < 0);

/** Toward the haze more and more ground lies waste, so the farmland has no edge of its own. */
const waste = (x: number, z: number): boolean => noise(x, z, 34) < (Math.max(Math.abs(x - 32) / 238, Math.abs(z - 5) / 335) - 0.62) * 1.9;

/** All round the city as one plain, and across the river behind the garden fronts. */
export function farFields(): Field[] {
  return [
    ...patchwork([-206, -330, 270, 340], 16.5, 11, (x, z, margin) => inCity(x, z, margin) || waste(x, z) || taken(x, z, margin)),
    ...patchwork([-560, -60, -340, 250], 30, 15, (x, z, margin) => inland(x, z) < 70 + margin),
  ];
}
