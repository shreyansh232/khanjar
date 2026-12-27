// Furnishing of the outer ward's buildings: guardroom, cells, magazine, barracks and stable.
import { cartLoad } from './fortCartLoad';
import { CELL_BARS, cs, type Kit } from './fortKit';
import {
  bench, brazier, charpai, chest, crate, hayHeap, jar, keg, rug, sacks, scrollShelf, table, weaponRack,
} from './fortFurnish';
import { hangingLamp, lampStand } from './fortLamps';
import { GUARDROOM } from './fortBlocks';
import { arcade } from './fortArcade';

/** The cell door the mission unlocks, and the knife cache's spot, as the plan exports them. */
export const CELL_DOOR = { x: -82.5, z: -14.5, half: 0.8 } as const;
export const KNIFE_CACHE = { x: -118, y: 1.1, z: 25.2 } as const;

export function furnishWard(kit: Kit): void {
  guardroom(kit);
  cells(kit);
  magazine(kit);
  barracks(kit);
  stable(kit);
  balcony(kit);
}

function guardroom(kit: Kit): void {
  rug(kit, -81, 15.3, 3.6, 2.6, '#8a2f2a');
  table(kit, -80.8, 15.3, 2.2, 0.9);
  bench(kit, -80.8, 14.35, 0);
  bench(kit, -80.8, 16.25, 0);
  weaponRack(kit, -84, 19.1, 's');
  weaponRack(kit, -80.2, 19.1, 's');
  charpai(kit, -85.6, 12.6, 1, 1);
  charpai(kit, -85.6, 17.9, 1, 3);
  scrollShelf(kit, -78.25, 13.6, 'w', 2.4, 1);
  brazier(kit, -79.2, 12);
  lampStand(kit, -86, 19);
  jar(kit, -86, 12.2);
  hangingLamp(kit, -82.5, 15.3, GUARDROOM.h - 0.3);
}

function cells(kit: Kit): void {
  const { x, z, half } = CELL_DOOR;
  // The frame stands 5 mm into the opening, so it alone is drawn on the jambs and under the head.
  for (const s of [-1, 1]) kit.skin(cs(x + s * (half + 0.095), 0, z - 0.06, 0.2, 3.0, 0.32), 'wood', '#a88458');
  kit.skin(cs(x, 2.795, z - 0.06, half * 2 + 0.6, 0.255, 0.32), 'wood', '#a88458');
  kit.skin(cs(x + half - 0.15, 1.2, z - 0.12, 0.3, 0.26, 0.1), 'dark', '#8a8a8a', { tag: CELL_BARS });
  kit.skin(cs(x + half - 0.15, 1.1, z - 0.18, 0.08, 0.16, 0.06), 'brass', '#c8a040', { tag: CELL_BARS });
  for (const y of [0.5, 2.2]) kit.skin(cs(x - half + 0.35, y, z - 0.12, 0.7, 0.1, 0.1), 'dark', '#8a8a8a', { tag: CELL_BARS });
  kit.collide([x - half, 0, z - 0.2, x + half, 2.8, z + 0.2], 'fort-cell-door');
  for (let u = -half + 0.08; u < half; u += 0.2) kit.skin(cs(x + u, 0, z - 0.1, 0.07, 2.8, 0.07), 'dark', '#9a9a9a', { tag: CELL_BARS });
  for (const y of [0.4, 1.4, 2.4]) kit.skin(cs(x, y, z - 0.1, half * 2, 0.09, 0.09), 'dark', '#9a9a9a', { tag: CELL_BARS });
  table(kit, -80.8, -12.4, 1.6, 0.7);
  bench(kit, -80.8, -11.5, 0);
  lampStand(kit, -85.8, -11.5);
  brazier(kit, -79.2, -13.4);
  weaponRack(kit, -85, -14.1, 'n', 1.4);
  for (const [sx, sz] of [[-85, -17.5], [-80, -17.7], [-82.6, -16.3]]) rug(kit, sx, sz, 1.6, 1.2, '#b79b4a', 0.0);
  jar(kit, -85.7, -17.9, 0.5, 0.8);
  crate(kit, -78.9, 0, -17.9, 0.6);
  kit.skin(cs(-85.9, 1.6, -18.0, 0.1, 0.1, 0.6), 'brass', '#554b44');
}

function magazine(kit: Kit): void {
  for (const wx of [-121.35, -110.65]) {
    for (let i = 0; i < 7; i++) keg(kit, wx, 0, 14.4 + i * 1.0);
    for (let i = 0; i < 6; i++) keg(kit, wx + (wx < -116 ? 0.1 : -0.1), 0.8, 14.9 + i * 1.0);
    for (let i = 0; i < 5; i++) keg(kit, wx + (wx < -116 ? 0.15 : -0.15), 1.6, 15.4 + i * 1.0);
  }
  for (let i = 0; i < 4; i++) keg(kit, -120.0 + i * 1.5, 0, 25.4);
  cartLoad(kit, -113, 25.2);
  sacks(kit, -120.4, 22.6, 1.0, 1.6);
  sacks(kit, -111.4, 20.5, 1.0, 1.4);
  table(kit, -116, 22.2, 1.6, 0.8);
  kit.skin(cs(-116, 0.8, 22.2, 0.5, 0.05, 0.35), 'plaster', '#efe4cc');
  for (const x of [-119.2, -112.8]) kit.skin(cs(x, 2.0, 25.85, 0.3, 0.5, 0.1), 'glow', '#ffffff');
  rug(kit, -116, 19, 1.6, 6, '#b79b4a', 0.0);
  crate(kit, -111.4, 0, 24.7, 0.9);
  crate(kit, -111.4, 0.9, 24.7, 0.7);
  // The knife cache: a locked case on the north wall, blades laid out on a rack.
  const { x, y, z } = KNIFE_CACHE;
  kit.solid(cs(x, 0, z + 0.2, 1.7, 0.75, 0.6), 'wood', '#b98f66', { tag: 'fort-knife-cache' });
  kit.skin(cs(x, y - 0.3, z - 0.05, 1.5, 0.05, 0.1), 'wood', '#d4b088');
  for (let i = 0; i < 6; i++) {
    kit.skin(cs(x - 0.6 + i * 0.24, y - 0.28, z - 0.05, 0.05, 0.12, 0.05), 'wood', '#3a2a1c');
    kit.skin(cs(x - 0.6 + i * 0.24, y - 0.16, z - 0.05, 0.03, 0.3, 0.02), 'brass', '#cfd2d4');
  }
  kit.skin(cs(-116, 2.2, 25.85, 0.3, 0.45, 0.1), 'glow', '#ffffff');
}

function barracks(kit: Kit): void {
  const cot = (x: number, z: number, i: number) => charpai(kit, x, z, 1, i);
  for (const z of [-17, -21.5, -24.2]) weaponRack(kit, -115.1, z, 'w', 1.6);
  crate(kit, -116.8, 0, -24.7, 0.8);
  table(kit, -116.2, -16.3, 1.4, 0.8);
  lampStand(kit, -117.7, -25);
  [-16.7, -18.9, -21.1, -23.3].forEach((z, i) => cot(-108.4, z, i));
  [-18.9, -21.1, -23.3].forEach((z, i) => cot(-113.6, z, i + 4));
  chest(kit, -111, -24.8, 0);
  lampStand(kit, -109.8, -24.9);
  rug(kit, -111, -20, 2.6, 3.6, '#7a2f5c');
  hangingLamp(kit, -111, -20, 3.6, 0.8);
  kit.lift(3.9, () => {
    [-16.7, -18.9, -21.1, -23.3].forEach((z, i) => cot(-108.4, z, i + 1));
    [-17.5, -19.7, -21.905, -24.1].forEach((z, i) => cot(-113.6, z, i + 5));
    sacks(kit, -118, -16.4, 2.2, 0.9);
    bench(kit, -116.5, -23.8, 0);
    weaponRack(kit, -115.1, -17.5, 'w', 1.6);
    lampStand(kit, -111, -15.7);
    chest(kit, -111, -24.8, 0);
    hangingLamp(kit, -118, -20, 7.4, 0.8);
    hangingLamp(kit, -111, -20, 7.4, 0.8);
  });
}

/** A timber balcony over the barracks doors, reached from the dormitory above. */
function balcony(kit: Kit): void {
  const [x0, x1, z0, z1] = [-120.6, -108, -14.5, -13];
  kit.solid([x0, 3.62, z0, x1, 3.9, z1], 'wood', '#c8a47c', { tag: 'fort-balcony' });
  kit.solid([x0, 3.9, z1 - 0.1, x1, 4.9, z1], 'jali', '#d9b48a', { tag: 'fort-balcony' });
  for (const x of [x0, x1 - 0.1]) kit.solid([x, 3.9, z0, x + 0.1, 4.9, z1], 'jali', '#d9b48a', { tag: 'fort-balcony' });
  for (const x of [-120.3, -114.6, -108.3]) kit.solid(cs(x, 0, z1 - 0.15, 0.22, 3.62, 0.22), 'wood', '#b98f66', { tag: 'fort-balcony' });
  for (const x of [-119.4, -115.5, -111.3, -108.9]) kit.skin(cs(x, 3.2, z0 + 0.4, 0.14, 0.4, 0.8), 'wood', '#b98f66');
}

function stable(kit: Kit): void {
  const { piers, dividers } = STABLE_BAYS;
  // Its front is 5 mm behind the face of the wall it stands against.
  arcade(kit, { axis: 'x', line: -19.755, from: piers[0], to: piers[piers.length - 1], bays: piers.length - 1, top: 3.4, beam: 5.7, tag: 'fg-stable.n', mat: 'sandstone', color: '#d9b48a', depth: 0.5 });
  for (const x of dividers) kit.solid(cs(x, 0, -24.7, 0.14, 1.5, 2.6), 'wood', '#d4b088', { tag: 'fort-stall' });
  for (let i = 0; i < piers.length - 1; i++) {
    const mid = (piers[i] + piers[i + 1]) / 2;
    kit.solid(cs(mid, 0, -25.55, 1.8, 0.55, 0.6), 'wood', '#dcbc94', { tag: 'fort-manger' });
    kit.skin(cs(mid, 0.55, -25.55, 1.6, 0.12, 0.5), 'foliage', '#c9a84a');
    hayHeap(kit, mid - 0.7, -23.4, 1.3, 1.0, 0.6);
    kit.add(cs(mid + 0.8, 0, -23.2, 0.4, 0.4, 0.4), 'wood', '#dcbc94', { hit: 'prop', tag: 'fort-bucket', round: true });
  }
  jar(kit, -99.2, -20.9, 0.55, 0.9);
  crate(kit, -84.8, 0, -21.2, 0.8);
  // A second knife cache: an open case of throwing knives on the crate by the east door, flagged and lit.
  knifeCase(kit, -84.8, 0.8, -21.2);
}

/** Pier x positions of the stable's front arcade; the stall dividers stand on the inner ones. */
const PIERS = [-99.6, -96.6, -93.6, -90.6, -87.6, -84.6];
export const STABLE_BAYS = { piers: PIERS, dividers: PIERS.slice(1, -1) } as const;

/** An open case of throwing knives, blades up in a rack, with a red pennant and a lamp so it reads as a pickup. */
function knifeCase(kit: Kit, x: number, y: number, z: number): void {
  kit.skin(cs(x, y, z, 0.72, 0.12, 0.5), 'wood', '#8a6a4c');
  kit.skin(cs(x, y + 0.1, z, 0.64, 0.03, 0.42), 'cloth', '#7a2f2a');
  kit.skin(cs(x, y + 0.12, z - 0.24, 0.72, 0.42, 0.03), 'wood', '#a07c58');
  for (let i = 0; i < 6; i++) {
    const kx = x - 0.28 + i * 0.112;
    kit.skin(cs(kx, y + 0.12, z + 0.02, 0.05, 0.1, 0.05), 'dark', '#3a2a1c');
    kit.skin(cs(kx, y + 0.22, z + 0.02, 0.025, 0.26, 0.012), 'brass', '#e8eef2');
  }
  kit.skin(cs(x + 0.34, y, z + 0.2, 0.03, 1.0, 0.03), 'wood', '#a07c58');
  kit.skin(cs(x + 0.5, y + 0.78, z + 0.2, 0.34, 0.22, 0.02), 'cloth', '#c0392b');
  kit.skin(cs(x - 0.34, y + 0.2, z + 0.24, 0.1, 0.14, 0.1), 'glow', '#ffe0a0');
}
