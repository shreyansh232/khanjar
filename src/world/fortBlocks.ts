// The buildings of the fort, as data: where they stand, which walls they have, where their doors are.
// fortBuild.ts turns each into masonry; fortFurnish.ts fills the rooms. All stand inside the curtain walls
// (see fortLayout.ts) and are climbable to their roofs by the string courses on their `climb` sides.
import type { Block, Door, Side } from './fortBuild';
import { HALL } from './fortPalaceRooms';
import { POSTERN } from './fortLayout';

const RED = '#a9553a';
const BUFF = '#d9b48a';
const LIME = '#efe4cc';
const PLASTER = '#e9dcc0';
const CLOSED: Side = { wall: false };
/** Lined but walled by a neighbour: any door of the neighbour's in that wall is listed here too, or the lining hangs across it. */
const BACKED: Side = { wall: false, lined: true };
const wall = (doors?: Door[], climb?: Side['climb']): Side => ({ wall: true, doors, climb });
const at = (...xs: number[]): Door[] => xs.map((x) => ({ at: x }));

const OUTER = { storeys: 1, h: 6, mat: 'sandstone', body: RED, trim: BUFF, lining: PLASTER } as const;
const PALACE = { mat: 'plaster', body: LIME, trim: RED, lining: '#f1e8d2' } as const;

/** Ward blocks stand against the curtain walls, which close their outer sides. */
export const GUARDROOM: Block = {
  ...OUTER, id: 'fg-guard', x0: -87, x1: -78, z0: 10.5, z1: 20,
  n: wall(), e: BACKED, s: wall(at(-83), 'lane'), w: wall(at(15), 'lane'),
  floors: [{ x0: -87, x1: -78, z0: 10.5, z1: 20, mat: 'paving', color: '#dcc29c' }],
};

export const CELLS: Block = {
  ...OUTER, id: 'fg-cells', x0: -87, x1: -78, z0: -19, z1: -10,
  n: wall(at(-83), 'lane'), e: BACKED, s: wall(), w: wall(undefined, 'lane'),
  parts: [{ x0: -86.3, x1: -78, z0: -14.5, z1: -14.5, doors: [{ at: -82.5, w: 1.6 }] }],
  floors: [{ x0: -87, x1: -78, z0: -19, z1: -10, mat: 'paving', color: '#b9a27e' }],
};

export const MAGAZINE: Block = {
  ...OUTER, id: 'fg-mag', x0: -123, x1: -109, z0: 12, z1: 26, thick: 1,
  n: BACKED, e: wall(undefined, 'lane'), s: wall(at(-116), 'lane'), w: wall(),
  floors: [{ x0: -123, x1: -109, z0: 12, z1: 26, mat: 'paving', color: '#d2b68e' }],
};

export const BARRACKS: Block = {
  ...OUTER, id: 'fg-bar', x0: -121.5, x1: -107, z0: -26, z1: -14.5, storeys: 2, h: 7.7,
  n: wall([...at(-118, -111), { at: -112.9, y0: 3.9 }]), e: wall(undefined, 'lane'), s: BACKED, w: wall(),
  parts: [
    { x0: -114.5, x1: -114.5, z0: -25.3, z1: -15.2, doors: [{ at: -20.5 }] },
    { x0: -114.5, x1: -114.5, z0: -25.3, z1: -15.2, doors: [{ at: -20.5, y0: 3.9 }], level: 1 },
  ],
  floorVoids: [{ x0: -120.6, x1: -118.4, z0: -24.2, z1: -17.4 }],
  floors: [{ x0: -121.5, x1: -107, z0: -26, z1: -14.5, mat: 'tiles', color: '#d8be98' }],
};

export const STABLE: Block = {
  ...OUTER, id: 'fg-stable', x0: -100, x1: -84, z0: -26, z1: -19.5,
  n: CLOSED, e: wall(undefined, 'lane'), s: BACKED, w: wall(undefined, 'lane'),
  floors: [{ x0: -100, x1: -84, z0: -26, z1: -19.5, mat: 'dirt', color: '#ecc890' }],
};

export const DAFTAR_WING: Block = {
  ...PALACE, id: 'fp-daftar', x0: -164, x1: -132, z0: 14, z1: 26, storeys: 2, h: 7.7,
  n: { ...BACKED, doors: [{ at: POSTERN.x, w: 1.6 }] }, e: wall(at(20), 'lane'), s: wall([{ at: -152 }, { at: -136 }, { at: -144, y0: 3.9 }]), w: BACKED,
  parts: [
    { x0: -148, x1: -148, z0: 14.7, z1: 26, doors: [{ at: 18 }] },
    { x0: -148, x1: -148, z0: 14.7, z1: 26, level: 1 },
    { x0: -141, x1: -141, z0: 14.7, z1: 26, doors: [{ at: 20.5 }] },
    { x0: -141, x1: -141, z0: 14.7, z1: 26, level: 1, doors: [{ at: 20.5, y0: 3.9 }] },
  ],
  floorVoids: [
    { x0: -164, x1: -148, z0: 14.7, z1: 26 },
    { x0: -140.2, x1: -138.2, z0: 15.5, z1: 24 },
  ],
  roofVoids: [{ x0: -157.2, x1: -154.8, z0: 18.8, z1: 21.2 }],
  floors: [
    { x0: -164, x1: -148, z0: 14.7, z1: 26, mat: 'carpet', color: '#d8c9b0' },
    { x0: -148, x1: -132, z0: 14.7, z1: 26, mat: 'marble', color: '#e2c9a2' },
  ],
};

export const WEST_BLOCK: Block = {
  ...PALACE, id: 'fp-west', storeys: 1, h: 6, x0: -164, x1: -155, z0: -14, z1: 14,
  n: BACKED, e: { ...wall(at(-9, 0, 9), 'street'), bare: [10.7, 14] }, s: { ...BACKED, doors: at(-157) }, w: BACKED,
  parts: [
    { x0: -164, x1: -155.7, z0: 4.5, z1: 4.5, doors: [{ at: -160 }] },
    { x0: -164, x1: -155.7, z0: -4.5, z1: -4.5, doors: [{ at: -160 }] },
  ],
  floors: [{ x0: -164, x1: -155, z0: -14, z1: 14, mat: 'carpet', color: '#cdb892' }],
};

export const SOUTH_WEST: Block = {
  ...PALACE, id: 'fp-sw', storeys: 1, h: 6, x0: -164, x1: -150, z0: -26, z1: -14,
  n: wall(at(-157), 'lane'), e: wall([{ at: -20 }]), s: BACKED, w: BACKED,
  floors: [{ x0: -164, x1: -150, z0: -26, z1: -14, mat: 'carpet', color: '#b9a07c' }],
};

export const SOUTH_HALL: Block = {
  ...PALACE, id: 'fp-hall', storeys: 1, h: 6, x0: -150, x1: -132, z0: -26, z1: -14,
  n: CLOSED, e: wall(at(-20), 'lane'), s: BACKED, w: { ...BACKED, doors: at(-20) },
  floors: [{ x0: -150, x1: -132, z0: -26, z1: -14, mat: 'marble', color: '#efe6d4' }],
  // No lamp and no window of its own: what is stacked in it must not meet a flame.
  unlit: true,
  roofVoids: [HALL.lattice],
};

export const BLOCKS: readonly Block[] = [
  GUARDROOM, CELLS, MAGAZINE, BARRACKS, STABLE, DAFTAR_WING, WEST_BLOCK, SOUTH_WEST, SOUTH_HALL,
];

/** Steps: interior flights (up to a floor) and the stairs from roofs to the rampart walk. */
export interface Stair {
  dir: 'x' | 'z';
  from: number;
  to: number;
  across: [number, number];
  base: number;
  top: number;
}
const WALK = 14;
export const STAIRS: readonly Stair[] = [
  { dir: 'z', from: -17.4, to: -24.2, across: [-120.6, -118.4], base: 0, top: 3.9 }, // barracks, up to the dorm
  { dir: 'z', from: 15.5, to: 24, across: [-140.2, -138.2], base: 0, top: 3.9 }, // daftar wing, up to the gallery
  { dir: 'z', from: 10.9, to: 19.6, across: [-79.4, -78], base: 6, top: WALK }, // guardroom roof to the east wall
  { dir: 'z', from: -10.4, to: -18.6, across: [-79.4, -78], base: 6, top: WALK }, // cells
  { dir: 'x', from: -121.5, to: -112.5, across: [24.6, 26], base: 6, top: WALK }, // magazine
  { dir: 'x', from: -109, to: -118, across: [-26, -24.6], base: 7.7, top: WALK }, // barracks roof walk
  { dir: 'x', from: -99, to: -90, across: [-26, -24.6], base: 6, top: WALK }, // stable
  { dir: 'x', from: -152, to: -143, across: [24.6, 26], base: 7.7, top: WALK }, // daftar wing roof
  { dir: 'x', from: -133, to: -142, across: [-26, -24.6], base: 6, top: WALK }, // audience hall roof
  { dir: 'z', from: 12.2, to: 14, across: [-163, -161], base: 6, top: 7.7 }, // west block roof up to the daftar wing
];
