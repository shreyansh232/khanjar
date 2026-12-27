// The outer ward's open ground: the well and troughs, hay, carts, tents with cook fires, crates for cover,
// lamp posts along the road, the culvert's drain and the postern's door. Solid things collide (fortKit.ts).
import { CylinderGeometry } from 'three';
import { place } from './batch';
import { CULVERT, GATE, POSTERN, RAMPART, THICK, FORT_BOUNDS } from './fortLayout';
import { banner, flagpole, torch } from './fortDetail';
import { charpai, crate, hayHeap, jar, sacks } from './fortFurnish';
import { FITTINGS_SUFFIX, cs, colour, type Kit } from './fortKit';

const WHEEL = new CylinderGeometry(0.5, 0.5, 0.1, 14).rotateZ(Math.PI / 2);
const HAY = '#c9a84a';
const WATER = '#3f5f63';
/** Heaps of straw on the ground, [x, z, width, depth]: three by the stables, one by the magazine and one in it. */
const HEAPS = [
  [-105.9, -23.8, 1.6, 1.34], [-104.2, -15.8, 2.64, 2.2], [-108.5, -11.5, 2.88, 2.4], [-107.4, 15.5, 2.4, 2.0], [-119.8, 14.1, 1.6, 1.4],
] as const;
/** Straw deep enough for a man to get down into: the heaps, and the load of the cart by the gate yard. */
export const HAY_TO_HIDE_IN: ReadonlyArray<readonly [x: number, z: number, width: number, depth: number]> = [...HEAPS, [-88.5, -17, 2.0, 1.2]];

export function addYard(kit: Kit): void {
  well(kit, -95, -13);
  troughs(kit);
  haystacks(kit);
  cart(kit, -99.2, -15.5, false, 0);
  cart(kit, -88.5, -17, true, 1);
  cart(kit, -105.5, 10.6, false, 2);
  tent(kit, -97.5, 17.5, 0);
  tent(kit, -91.6, 17.5, 1);
  cover(kit);
  lampPosts(kit);
  culvertYard(kit);
  posternDoor(kit);
  gateDetail(kit);
}

function well(kit: Kit, x: number, z: number): void {
  kit.add(cs(x, 0, z, 2.2, 0.9, 2.2), 'sandstone', '#c9a07a', { hit: 'prop', tag: 'fort-well', round: true });
  kit.add(cs(x, 0.9, z, 2.4, 0.12, 2.4), 'sandstone', '#d9b48a', { round: true });
  kit.add(cs(x, 0.85, z, 1.6, 0.06, 1.6), 'water', '#1d2a2c', { round: true });
  for (const s of [-1, 1]) kit.solid(cs(x + s * 1.05, 0.9, z, 0.18, 1.9, 0.18), 'wood', '#c8a47c', { tag: 'fort-well' });
  kit.skin(cs(x, 2.7, z, 2.5, 0.16, 0.18), 'wood', '#c8a47c');
  kit.skin(cs(x, 1.9, z, 0.5, 0.5, 0.5), 'wood', '#d4b088');
  kit.skin(cs(x, 1.4, z, 0.04, 1.3, 0.04), 'plain', '#6b5a44');
}

function troughs(kit: Kit): void {
  for (const [x, z] of [[-92, -17.8], [-98, -17.8]]) {
    kit.solid(cs(x, 0, z, 3.2, 0.6, 0.7), 'sandstone', '#b8946e', { tag: 'fort-trough' });
    kit.skin(cs(x, 0.55, z, 2.9, 0.06, 0.45), 'water', WATER);
  }
}

function haystacks(kit: Kit): void {
  for (const [x, z, w, d] of HEAPS) hayHeap(kit, x, z, w, d, 1.0);
}

/** A bullock cart parked with its shafts down; `across` turns it a quarter. */
function cart(kit: Kit, x: number, z: number, across: boolean, load: number): void {
  const [w, d] = across ? [2.0, 1.2] : [1.2, 2.0];
  kit.solid(cs(x, 0.6, z, w, 0.1, d), 'wood', '#a98a68', { tag: 'fort-cart' });
  kit.solid(cs(x, 0, z, w * 0.55, 0.6, d * 0.55), 'wood', '#d4b088', { tag: 'fort-cart' });
  kit.skin(cs(x + (across ? 0 : -w / 2 + 0.03), 0.7, z + (across ? -d / 2 + 0.03 : 0), across ? w : 0.06, 0.35, across ? 0.06 : d), 'wood', '#a98a68');
  kit.skin(cs(x + (across ? 0 : w / 2 - 0.03), 0.7, z + (across ? d / 2 - 0.03 : 0), across ? w : 0.06, 0.35, across ? 0.06 : d), 'wood', '#a98a68');
  kit.skin(cs(x + (across ? -w / 2 - 0.9 : 0), 0.3, z + (across ? 0 : -d / 2 - 0.9), across ? 1.8 : 0.08, 0.08, across ? 0.08 : 1.8), 'wood', '#a98a68');
  kit.deco((batch) => {
    for (const s of [-1, 1]) {
      const [wx, wz] = across ? [x - 0.1, z + s * (d / 2 + 0.06)] : [x + s * (w / 2 + 0.06), z];
      batch.add('wood', WHEEL, place(wx, 0.55, wz, across ? Math.PI / 2 : 0, 1.1, 1.1, 1.1), { color: colour('#8a6a4a'), worldUV: true });
    }
  });
  if (load % 2 === 0) sacks(kit, x, z, w * 0.8, d * 0.5);
  else kit.skin(cs(x, 0.7, z, w * 0.7, 0.5, d * 0.7), 'plain', HAY);
}

/** A shamiana: cloth awning on four poles, with beds, a cook fire and water jars under it. */
function tent(kit: Kit, x: number, z: number, i: number): void {
  const [w, d] = [4.6, 3.4];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.solid(cs(x + sx * (w / 2 - 0.1), 0, z + sz * (d / 2 - 0.1), 0.14, 2.7, 0.14), 'wood', '#c8a47c', { tag: 'fort-pole' });
  const tones = [['#a3302a', '#e8dcc0'], ['#2c4a7a', '#e8dcc0']][i % 2];
  for (let k = 0; k < 6; k++) kit.skin(cs(x - w / 2 + (w / 6) * (k + 0.5), 2.7 + (k % 2) * 0.02, z, w / 6, 0.05, d + 0.4), 'cloth', tones[k % 2]);
  kit.skin(cs(x, 2.5, z - d / 2 - 0.25, w + 0.2, 0.22, 0.04), 'cloth', tones[0]);
  charpai(kit, x - 1.4, z + 0.5, 1, i + 2);
  fire(kit, x + 1.1, z - 0.4);
  jar(kit, x + 1.9, z + 1.2, 0.5, 0.8);
}

function fire(kit: Kit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 1.0, 0.25, 1.0), 'sandstone', '#8f7658', { tag: 'fort-fire' });
  kit.skin(cs(x, 0.2, z, 0.34, 0.07, 0.34), 'glow', '#ff6a1a');
  for (const [dx, dz, w, d] of [[0, -0.12, 0.7, 0.09], [0.05, 0.13, 0.62, 0.08], [-0.13, 0, 0.09, 0.66], [0.14, 0.02, 0.08, 0.6]]) {
    kit.skin(cs(x + dx, w > d ? 0.25 : 0.32, z + dz, w, 0.09, d), 'wood', '#3a2c22', { round: false });
  }
  kit.flame(x, 0.3, z, 0.7, true);
}

/** Crates, sacks and jars grouped as cover across the open ward. */
function cover(kit: Kit): void {
  const groups: Array<[number, number]> = [[-118, -11.5], [-118, 11], [-103, 12.5], [-96, -8.5], [-92, -10.5], [-92, 10.5]];
  groups.forEach(([x, z], i) => {
    crate(kit, x, 0, z, 0.9);
    crate(kit, x + 0.95, 0, z + 0.1, 0.7);
    if (i % 2 === 0) crate(kit, x + 0.2, 0.9, z, 0.6);
    else sacks(kit, x - 0.2, z + 1.1, 1.0, 0.7);
  });
}

function lampPosts(kit: Kit): void {
  for (const x of [-80, -88, -96, -104, -120]) {
    for (const z of [-3.6, 3.6]) {
      kit.solid(cs(x, 0, z, 0.3, 2.3, 0.3), 'sandstone', '#d9b48a', { tag: 'fort-lamppost' });
      kit.skin(cs(x, 2.3, z, 0.5, 0.1, 0.5), 'sandstone', '#d9b48a');
      kit.skin(cs(x, 2.4, z, 0.3, 0.4, 0.3), 'glow', '#ffffff');
      kit.skin(cs(x, 2.8, z, 0.44, 0.08, 0.44), 'brass', '#ffffff');
    }
  }
}

/** The drain's mouth in the south wall, and the channel running out through the stable yard: wet stone, a raised grating and lamps. */
function culvertYard(kit: Kit): void {
  const z0 = FORT_BOUNDS.south + THICK;
  const x = CULVERT.x;
  kit.skin(cs(x, 0, z0 - 2, CULVERT.half * 2 - 0.2, 0.04, THICK), 'plain', '#3f5560');
  kit.skin(cs(x, 0, z0 + 2.5, 1.4, 0.03, 5), 'water', WATER);
  for (const s of [-1, 1]) kit.skin(cs(x + s * 0.8, 0, z0 + 2.5, 0.2, 0.14, 5), 'sandstone', '#b8946e');
  kit.skin(cs(x, 0, FORT_BOUNDS.south - 0.6, 3.6, 0.1, 1.2), 'sandstone', '#a07a58');
  kit.skin(cs(x, 1.95, z0 - THICK - 0.05, CULVERT.half * 2 + 0.7, 0.45, 0.14), 'sandstone', '#d9b48a');
  // A raised grating (iron bars set in the lintel), mossy streaks on the wet walls and a lamp at each end.
  for (let i = 0; i < 9; i++) kit.skin(cs(x - 0.7 + i * 0.175, 1.9, FORT_BOUNDS.south - 0.09, 0.04, 0.42, 0.04), 'dark', '#8a8a8a');
  kit.skin(cs(x, 2.2, FORT_BOUNDS.south - 0.09, CULVERT.half * 2 + 0.1, 0.05, 0.05), 'dark', '#8a8a8a');
  for (const s of [-1, 1]) for (const dz of [-1.5, -3.0]) kit.skin(cs(x + s * (CULVERT.half - 0.015), 0, z0 + dz, 0.03, 0.4, 0.5), 'foliage', '#3f5a2e');
  for (const [lx, lz] of [[x + CULVERT.half - 0.08, z0 - 1.2], [x - CULVERT.half + 0.08, z0 - 3.0]]) {
    kit.skin(cs(lx, 1.5, lz, 0.1, 0.06, 0.12), 'brass', '#ffffff');
    kit.skin(cs(lx, 1.56, lz, 0.1, 0.18, 0.1), 'glow', '#ffd8a0');
  }
  kit.skin(cs(x + 1.1, 2.1, z0 + 0.2, 0.12, 0.3, 0.12), 'glow', '#ffd8a0');
  kit.skin(cs(x + 1.1, 2.4, z0 + 0.2, 0.2, 0.06, 0.2), 'brass', '#ffffff');
  for (const s of [-1, 1]) kit.skin(cs(x + s * (CULVERT.half + 0.115), 0, FORT_BOUNDS.south - 0.1, 0.24, 1.7, 0.1), 'sandstone', '#e0bd92');
}

/** The postern's plank door, strapped and studded, in the outer end of its passage. */
function posternDoor(kit: Kit): void {
  const z = FORT_BOUNDS.north;
  kit.solid([POSTERN.x - POSTERN.half, 0, z - 0.5, POSTERN.x + POSTERN.half, POSTERN.top, z], 'wood', '#a88458', { tag: 'fort-postern' });
  for (const y of [0.5, 1.3, 2.1]) kit.skin(cs(POSTERN.x, y, z + 0.02, POSTERN.half * 2, 0.12, 0.05), 'dark', '#ffffff', { tag: `fort-postern${FITTINGS_SUFFIX}` });
  kit.skin(cs(POSTERN.x + 0.55, 1.2, z + 0.04, 0.16, 0.2, 0.05), 'brass', '#ffffff', { tag: `fort-postern${FITTINGS_SUFFIX}` });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
    kit.skin(cs(POSTERN.x - 0.6 + i * 0.4, 0.3 + j * 0.42, z + 0.04, 0.08, 0.08, 0.04), 'brass', '#ffffff', { tag: `fort-postern${FITTINGS_SUFFIX}` });
  }
  kit.skin(cs(POSTERN.x, 0, z + 0.3, POSTERN.half * 2 + 1.2, 0.2, 0.7), 'sandstone', '#c9a07a');
  torch(kit, POSTERN.x - 1.4, 2.8, z, 0, 1);
  for (const s of [-1, 1]) {
    kit.skin(cs(POSTERN.x + s * 1.15, 3.25, z + 0.3, 0.06, 0.06, 0.5), 'brass', '#ffffff');
    kit.skin(cs(POSTERN.x + s * 1.15, 2.95, z + 0.55, 0.18, 0.05, 0.18), 'brass', '#ffffff');
    kit.skin(cs(POSTERN.x + s * 1.15, 3.0, z + 0.55, 0.14, 0.26, 0.14), 'glow', '#ffe0a0');
  }
  for (let i = 0; i < 5; i++) kit.skin(cs(POSTERN.x - 0.6 + i * 0.3, 2.78, z + 0.04, 0.06, 0.3, 0.05), 'dark', '#8a8a8a');
  for (const s of [-1, 1]) for (const hy of [0.5, 1.4, 2.2]) kit.skin(cs(POSTERN.x + s * (POSTERN.half + 0.02), hy, z + 0.04, 0.12, 0.1, 0.08), 'dark', '#8a8a8a');
  // The passage through the wall: a paved floor, lamps, and a stone surround where it opens into the stair hall.
  const inner = z - THICK;
  kit.skin([POSTERN.x - POSTERN.half, 0, inner, POSTERN.x + POSTERN.half, 0.03, z - 0.5], 'marble', '#cdb48c');
  // The surround stands 5 mm into the opening, so it alone is drawn on its reveals.
  for (const s of [-1, 1]) kit.skin(cs(POSTERN.x + s * (POSTERN.half + 0.115), 0, inner + 0.04, 0.24, POSTERN.top + 0.1, 0.1), 'sandstone', '#e0bd92');
  kit.skin(cs(POSTERN.x, POSTERN.top - 0.005, inner + 0.04, POSTERN.half * 2 + 0.5, 0.265, 0.12), 'sandstone', '#e0bd92');
  torch(kit, POSTERN.x + POSTERN.half + 0.3, 2.3, inner + 0.15, 0, -1);
  torch(kit, POSTERN.x - POSTERN.half - 0.3, 2.3, inner + 0.15, 0, -1);
}

/** Torches and banners in and around the main gate. */
function gateDetail(kit: Kit): void {
  const x0 = GATE.x;
  for (const sx of [-1.2, 1.4]) {
    torch(kit, x0 + sx, 3.2, GATE.half, 0, -1);
    torch(kit, x0 + sx, 3.2, -GATE.half, 0, 1);
  }
  const east = FORT_BOUNDS.east;
  banner(kit, east + 0.04, 9.5, 2.4, 1, 0, 1.6, 3.5, '#a3302a');
  banner(kit, east + 0.04, 9.5, -2.4, 1, 0, 1.6, 3.5, '#a3302a');
  flagpole(kit, east - 2.4, RAMPART + 0.2, 0, 6, '#c0392b');
}
