// The cloth market (katra): a lane of drapers' shops behind a gate at each end, both shut at night. It enters straight,
// opens on a small court where cloth is dyed and dried, and leaves by a second lane that does not line up with the
// first, so you never see through it. Lengths of cloth hang across overhead; the way over the roofs is by planks.
import { Matrix4 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { DYES } from '../props';
import { createRng, pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER, UNIT_PLANE } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { gateLeaves, greatGate, type GateSpec } from './gateworks';
import { floor } from './parts';
import { treeSeat } from './square';
import type { TreeSpec } from './trees';

export const KATRA_TREES: readonly TreeSpec[] = [{ species: 'neem', x: 66.6, z: 62.4, h: 8.5 }, { species: 'neem', x: 96, z: 78, h: 9 }];

const EAST: GateSpec = {
  id: 'katra-east', x: 35.3, z: 63, through: 'x', width: 11, depth: 3.8, height: 9.6,
  openings: [{ at: 0, half: 2, soffit: 5.2 }], kiosks: 2, domes: 'stone', climb: 'e',
};
const WEST: GateSpec = {
  id: 'katra-west', x: 91.8, z: 66.8, through: 'x', width: 9.4, depth: 3.6, height: 8.6,
  openings: [{ at: 0, half: 1.4, soffit: 4.4 }], kiosks: 2, domes: 'stone', climb: 'w', mat: 'plaster', color: '#e2cba2',
};

/** Undyed cotton: what most of the stock is, and what every dye fades toward. */
const PALE = colour('#dccaa4');

export function addKatra(kit: CityKit): void {
  greatGate(kit, EAST);
  gateLeaves(kit, EAST, false);
  greatGate(kit, WEST);
  gateLeaves(kit, WEST, false);
  floor(kit, [33.4, 61, 57.5, 65], 0.013, 'paving', '#cf9877');
  floor(kit, [57.5, 59, 71, 77.5], 0.012, 'paving', '#c99170');
  const rng = createRng(1618);
  // Few enough that the sky shows between them, and a lamp in every gap for the buyers to judge a dye by.
  for (const [x, y] of [[41.2, 5.7], [47.6, 6.1], [54.2, 5.7]] as const) overhead(kit, x, 61, 64.7, y, rng);
  for (const [x, y] of [[75.2, 5.6], [83.6, 6]] as const) overhead(kit, x, 65, 68.8, y, rng);
  for (const [x, z] of [[44.2, 63.9], [51, 61.3], [57.6, 64], [79.2, 68.2], [87.4, 65.9]] as const) shopLamp(kit, x, 2.55, z);
  dyers(kit);
  treeSeat(kit, 66.6, 62.4);
  counters(kit, rng);
}

/** A bolt of cloth slung from roof to roof across the lane (`x` east to west), sagging: shade, and the market's sign. */
function overhead(kit: CityKit, x: number, z0: number, z1: number, y: number, rng: Rng): void {
  const [color, stripe] = [pick(rng, DYES), pick(rng, DYES)].map((dye) => dye.clone().lerp(PALE, range(rng, 0.3, 0.55)));
  const w = range(rng, 1.3, 1.8);
  const parts = 6;
  const at = (t: number): readonly [number, number] => [z0 + (z1 - z0) * t, y - 0.75 * (1 - (2 * t - 1) ** 2)];
  kit.deco((batch) => {
    for (let i = 0; i < parts; i++) {
      const [[za, ya], [zb, yb]] = [at(i / parts), at((i + 1) / parts)];
      const length = Math.hypot(zb - za, yb - ya) + 0.01;
      const lie = place(x, (ya + yb) / 2, (za + zb) / 2).multiply(new Matrix4().makeRotationX(-Math.atan2(yb - ya, zb - za) - Math.PI / 2));
      batch.add('cloth', UNIT_PLANE, lie.clone().multiply(place(0, 0, 0, 0, w, length, 1)), { color });
      for (const s of [-1, 1]) batch.add('cloth', UNIT_PLANE, lie.clone().multiply(place(s * (w / 2 - 0.12), 0, -0.004, 0, 0.12, length, 1)), { color: stripe });
    }
  });
}

/** A brass lamp on a chain from a bracket, burning by day where the cloths keep the sun off. */
function shopLamp(kit: CityKit, x: number, y: number, z: number): void {
  kit.skin(cs(x, y, z, 0.17, 0.26, 0.17), 'glow', '#ffffff');
  kit.skin(cs(x, y - 0.05, z, 0.24, 0.05, 0.24), 'brass', '#b08a48');
  kit.skin(cs(x, y + 0.26, z, 0.26, 0.09, 0.26), 'brass', '#b08a48');
  kit.skin(cs(x, y + 0.35, z, 0.025, 0.75, 0.025), 'iron', '#4a4038');
}

/** Sunken vats of indigo and madder, wet cloth over rails, and the rinsing tank. */
function dyers(kit: CityKit): void {
  const vats = [['#26386e', 59.6, 71], ['#26386e', 61.4, 71.6], ['#8c2f2a', 59.8, 73], ['#c08a2c', 61.7, 73.6]] as const;
  for (const [dye, x, z] of vats) {
    kit.solid(cs(x, 0, z, 1.35, 0.55, 1.35), 'brick', '#dcc0a8', { tag: 'vat', round: true });
    kit.skin(cs(x, 0.555, z, 1.05, 0.01, 1.05), 'plain', dye, { round: true });
  }
  kit.solid([65.4, 0, 70.6, 69.6, 0.42, 74.6], 'sandstone', '#c98a68', { tag: 'tank' });
  kit.pool([65.75, 70.95, 69.25, 74.25], 0.43);
  const rng = createRng(77);
  for (const [z, x0, x1] of [[75.4, 59.4, 64.4], [76.6, 60.2, 65.6]] as const) dryingLine(kit, x0, x1, z, rng);
}

/** A rail on two posts with lengths of new cloth thrown over it, low enough to duck behind. */
function dryingLine(kit: CityKit, x0: number, x1: number, z: number, rng: Rng): void {
  const y = 2.05;
  for (const x of [x0, x1]) kit.solid(cs(x, 0, z, 0.12, y + 0.1, 0.12), 'timber', '#8f7052', { tag: 'pole' });
  kit.skin(cs((x0 + x1) / 2, y, z, x1 - x0, 0.08, 0.08), 'timber', '#8f7052');
  kit.deco((batch) => {
    for (let x = x0 + 0.65; x < x1 - 0.4; x += 1.12) {
      const [color, drop] = [pick(rng, DYES), range(rng, 1.2, 1.75)];
      for (const s of [-1, 1]) {
        const hang = place(x, y + 0.06, z).multiply(new Matrix4().makeRotationX(s * 0.05)).multiply(place(0, -drop / 2, s * 0.05, 0, 1.02, drop, 1));
        batch.add('cloth', UNIT_PLANE, hang, { color });
      }
    }
  });
}

/** Folded stock on low platforms outside the shops, and bolts stood on end. */
function counters(kit: CityKit, rng: Rng): void {
  for (const [x, z] of [[42.4, 64.2], [51.8, 63.7], [41, 61.7], [54.6, 60.9], [74.8, 65.5], [84.6, 66.1], [85.6, 67.5]] as const) {
    kit.solid(cs(x, 0, z, 2.1, 0.4, 0.75), 'wood', '#a07c58', { tag: 'counter' });
    kit.deco((batch) => {
      for (let u = -0.85; u < 0.9; u += 0.34) for (let k = 0, y = 0.4; k < 4 + Math.floor(rng() * 5); k++, y += 0.062) {
        batch.add('cloth', UNIT_BOX, place(x + u, y, z + range(rng, -0.03, 0.03), range(rng, -0.05, 0.05), 0.31, 0.058, 0.5), { color: pick(rng, DYES).clone().lerp(PALE, range(rng, 0.1, 0.5)) });
      }
    });
  }
  for (const [x, z] of [[56.4, 60.6], [70.2, 69.8], [80.2, 65.2]] as const) {
    kit.deco((batch) => { for (let i = 0; i < 5; i++) batch.add('cloth', UNIT_CYLINDER, place(x + range(rng, -0.3, 0.3), 0, z + range(rng, -0.18, 0.18), 0, 0.2, range(rng, 1, 1.5), 0.2), { color: i % 2 ? pick(rng, DYES) : colour(STONE.cream) }); });
  }
}
