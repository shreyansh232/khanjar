// The bathing steps upstream of the prince's mansion: a stone terrace at the end of its own street, a row of kiosks on
// the brink, broad steps going down into the river between platforms where Brahmins sit under straw umbrellas, a small
// temple with a curved tower, and boats nosed in below.
import { ConeGeometry, LatheGeometry, Vector2 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { DYES, basket, brassPot } from '../props';
import { createRng, pick, range } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER, UNIT_PLANE } from '../shapes';
import { addBoat } from './boats';
import { STONE, type CityKit } from './cityKit';
import { OCTAGON } from './forms';
import { archRow, floor, steps } from './parts';
import { WATER_LEVEL } from './river';
import { CITY, GHAT } from './sites';
import { pitch, treeSeat } from './square';
import { roofKiosk } from './toppings';
import type { TreeSpec } from './trees';
import { bullockCart } from './yard';

const [WATER, S, STREET, N] = GHAT;
/** The terrace: from the head of the street stairs to the brink. */
const TOP = { y: 2.7, west: STREET - 4, east: STREET - 17 } as const;
export const GHAT_PIPAL: TreeSpec = { species: 'pipal', x: -137.8, z: 107.4, h: 10.5 };
const UMBRELLA = new ConeGeometry(1, 0.42, 14, 1, true);
/** Curved temple tower of the north, unit base and height. */
const SHIKHARA = new LatheGeometry([[0.5, 0], [0.5, 0.12], [0.485, 0.3], [0.44, 0.5], [0.36, 0.7], [0.25, 0.86], [0.15, 0.95], [0.13, 1]].map(([x, y]) => new Vector2(x, y)), 4, Math.PI / 4);

export function addGhat(kit: CityKit): void {
  kit.solid([TOP.east, 0, S, TOP.west, TOP.y, N], 'sandstone', '#c4805e', { tag: 'ghat', grime: 1 });
  floor(kit, [TOP.east, S, TOP.west, N], TOP.y + 0.012, 'paving', '#dba683');
  archRow(kit, { side: 'w', line: TOP.west, from: S + 0.5, to: S + 5.5, y: 0.2, bay: 2.5, open: 1.5, spring: 1, color: STONE.red, trim: STONE.buff, shade: ['door', 'niche'] });
  archRow(kit, { side: 's', line: S, from: TOP.east + 1, to: TOP.west - 1, y: 0.2, bay: 2.6, open: 1.5, spring: 1, color: STONE.red, trim: STONE.buff, shade: ['door', 'niche'] });
  steps(kit, { up: 'e', rect: [TOP.west, S + 6, STREET, N - 4], y0: 0, y1: TOP.y });
  // Down into the river: long low steps, broken by three platforms that stay above the water. At the north they run on
  // to the city wall: stopped at the terrace they left a slot behind the river tower that nobody could be led out of.
  steps(kit, { up: 'w', rect: [WATER - 1.5, S, TOP.east, CITY[3]], y0: 0, y1: TOP.y, color: '#bd7d5c' }, 'ghat');
  for (const z of [S + 1.8, (S + N) / 2, N - 1.8]) {
    kit.solid(cs(TOP.east - 5.5, 0, z, 3.4, 1.55, 3.2), 'sandstone', STONE.red, { tag: 'ghat' });
    kit.skin(cs(TOP.east - 5.5, 1.55, z, 3.7, 0.12, 3.5), 'sandstone', STONE.buff);
    umbrella(kit, TOP.east - 5.5, 1.67, z);
  }
  for (const z of [S + 2.2, S + 8, N - 13, N - 7.4]) roofKiosk(kit, TOP.east + 1.6, TOP.y, z, false, 1.25);
  temple(kit, TOP.east + 6.4, N - 4.2);
  washing(kit);
  street(kit);
  bathersThings(kit);
  addBoat(kit, { kind: 'ferry', x: WATER - 6.2, z: S + 4 });
  addBoat(kit, { kind: 'dugout', x: WATER - 4.6, z: N - 6, turned: true });
  addBoat(kit, { kind: 'lighter', x: WATER - 14, z: N + 6 });
}

/** Straw parasol on a leaning pole, with a plank seat under it. */
function umbrella(kit: CityKit, x: number, y: number, z: number): void {
  kit.solid(cs(x, y, z, 1.5, 0.3, 1.1), 'wood', '#9a7656', { tag: 'ghat' });
  kit.deco((batch) => {
    batch.add('wood', UNIT_CYLINDER, place(x + 0.7, y, z, 0, 0.07, 2.35, 0.07), { color: colour('#8a6a4c') });
    batch.add('thatch', UMBRELLA, place(x + 0.7, y + 2.25, z, 0, 1.5, 1.2, 1.5), { color: colour('#c9ad6c') });
  });
}

/** A river shrine: square cell under a curved tower, a porch toward the water. Not entered, not climbed. */
function temple(kit: CityKit, x: number, z: number): void {
  const y = TOP.y;
  kit.solid(cs(x, y, z, 6, 0.5, 6), 'sandstone', STONE.buff, { tag: 'temple' });
  kit.solid(cs(x, y + 0.5, z, 3.8, 3.2, 3.8), 'plaster', '#e9d3ac', { tag: 'temple' });
  kit.collide(cs(x, y + 3.7, z, 3.4, 20, 3.4), 'temple');
  kit.skin(cs(x, y + 3.6, z, 4.3, 0.22, 4.3), 'sandstone', STONE.buff);
  kit.deco((batch) => {
    batch.add('plaster', SHIKHARA, place(x, y + 3.8, z, 0, 5, 6.4, 5), { color: colour('#ecd8b4') });
    for (const s of [-1, 1]) {
      batch.add('plaster', SHIKHARA, place(x + s * 1.75, y + 3.8, z, 0, 1.6, 2.6, 1.6), { color: colour('#e4cba2') });
      batch.add('plaster', SHIKHARA, place(x, y + 3.8, z + s * 1.75, 0, 1.6, 2.6, 1.6), { color: colour('#e4cba2') });
    }
    batch.add('sandstone', OCTAGON, place(x, y + 10.1, z, 0, 1.5, 0.35, 1.5), { color: colour(STONE.buff) });
    batch.add('brass', UNIT_CYLINDER, place(x, y + 10.4, z, 0, 0.3, 0.8, 0.3));
    batch.add('wood', UNIT_CYLINDER, place(x + 0.3, y + 10.2, z, 0, 0.06, 2.8, 0.06), { color: colour('#8a6a4c') });
    batch.add('cloth', UNIT_PLANE, place(x + 0.95, y + 12.5, z, 0, 1.2, 0.7, 1), { color: colour('#d8761f') });
    batch.add('dark', UNIT_BOX, place(x - 1.9, y + 0.5, z, 0, 0.06, 2, 1.1));
    for (const s of [-1, 1]) batch.add('sandstone', UNIT_BOX, place(x - 2.6, y + 0.5, z + s * 1.1, 0, 0.28, 2.3, 0.28), { color: colour(STONE.buff) });
    batch.add('sandstone', UNIT_BOX, place(x - 2.5, y + 2.8, z, 0, 1.4, 0.2, 3), { color: colour(STONE.buff) });
    batch.add('brass', UNIT_CYLINDER, place(x - 2.6, y + 2.3, z, 0, 0.3, 0.34, 0.3));
  });
}

/** What a bather needs on the way: flowers, vermilion, brass jars for river water, a barber in the shade of a pipal. */
function street(kit: CityKit): void {
  const rng = createRng(1644);
  for (const [x, z, w, d, i] of [[-127, 106.6, 3.2, 2.6, 4], [-132.4, 107, 3, 2.8, 0], [-143.4, 106.4, 3.4, 2.6, 1], [-149, 107.2, 3, 2.6, 2]] as const) pitch(kit, x, z, w, d, i, rng);
  treeSeat(kit, GHAT_PIPAL.x, GHAT_PIPAL.z);
  bullockCart(kit, -122.6, 107.4, 'x', 1, 'empty');
  kit.beast('zebu', -140.8, 117.6, 1.9);
}

/** Washermen's stones in the shallows and their cloth spread on the bank downstream. */
function washing(kit: CityKit): void {
  const rng = createRng(1642);
  for (let i = 0; i < 4; i++) kit.solid(cs(WATER - 2.4 - (i % 2) * 0.8, 0, S - 3 - i * 2.1, 1.3, WATER_LEVEL + 0.34, 0.8), 'sandstone', '#b98a6a', { tag: 'stone' });
  kit.deco((batch) => {
    for (let i = 0; i < 16; i++) {
      const tone = rng() < 0.55 ? colour('#efe8d8') : pick(rng, DYES).clone().lerp(colour('#efe8d8'), 0.35);
      batch.add('cloth', UNIT_BOX, place(range(rng, -180.6, -178.8), 0.03, S - 2 - i * 1.6 + range(rng, -0.3, 0.3), range(rng, -0.1, 0.1), range(rng, 0.9, 1.3), 0.012, range(rng, 1.1, 1.5)), { color: tone });
    }
  });
}

function bathersThings(kit: CityKit): void {
  const rng = createRng(1643);
  kit.deco((batch) => {
    for (let i = 0; i < 9; i++) {
      const at = place(TOP.east + range(rng, 0.6, 9), TOP.y, range(rng, S + 1, N - 9));
      if (rng() < 0.5) brassPot(batch, at, 0, 0, 0, range(rng, 0.2, 0.32), rng);
      else basket(batch, at, 0, 0, 0, rng);
    }
  });
}
