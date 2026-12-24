// The strand between the fort's river wall and the water: where the elephants fought for the emperor's window, and on
// every other day the fishermen's and washermen's ground. Lines of wash to slip behind, nets on poles, two huts, a boat
// turned over for caulking.
import { Matrix4, PlaneGeometry, SphereGeometry, type Color } from 'three';
import { place, type Batcher } from '../batch';
import { colour, cs } from '../fortKit';
import { DYES, basket, pot } from '../props';
import { createRng, pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import type { CityKit } from './cityKit';
import { WATER_LEVEL, bankX } from './river';
import { NEAR_BANK } from './sites';
import type { Life } from './types';
import { fodder, mudHut } from './yard';

export const STRAND_LIFE: Life = {
  paths: [[[-177.4, -44], [-179, -22], [-178.4, -2], [-179.2, 18], [-177.6, 32]]],
  gatherings: [{ at: [-174.6, -17.6], count: 3, radius: 0.75 }, { at: [-173.6, 13], count: 3, radius: 0.75 }],
  rounds: [],
};

/** Half a hull lying keel up, one unit long. */
const KEEL = new SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);

export function addStrand(kit: CityKit): void {
  const rng = createRng(1652);
  for (const [x, z, length] of [[-175.2, -8, 7], [-176, 5.4, 6], [-182.4, 11, 6.5]] as const) washLine(kit, x, z, length, rng);
  for (const z of [-15, -18.4]) netRack(kit, -183.6, z, rng);
  mudHut(kit, -173.6, -28.6, 3.8, 3.4, 'e');
  mudHut(kit, -174.4, -35, 3.4, 4, 'e');
  fodder(kit, -172.4, -31.8, rng);
  boatKeelUp(kit, -182.6, -26);
  for (const z of [6, 8.6, 11.4]) kit.solid(cs(bankX(NEAR_BANK, z) - 1.6, 0, z, 1.2, WATER_LEVEL + 0.3, 0.8), 'sandstone', '#b98a6a', { tag: 'stone' });
  kit.collide(cs(-181.6, 0, -11.6, 1.8, 0.4, 0.9), 'kept');
  kit.deco((batch) => {
    const catches = place(-181.6, 0, -11.6);
    for (const u of [-0.6, 0, 0.6]) basket(batch, catches, u, 0, range(rng, -0.1, 0.1), rng);
    for (const [u, v] of [[-172, -26], [-172.5, -25.4], [-172.2, -24.7]] as const) pot(batch, place(u, 0, v), 0, 0, 0, range(rng, 0.4, 0.6), rng);
    // Lengths laid out on the sand, weighted at the corners.
    for (let i = 0; i < 11; i++) {
      const at = place(range(rng, -182.4, -180.8), 0.03, 14.8 + i * 1.7, range(rng, -0.12, 0.12), range(rng, 0.9, 1.2), 0.012, range(rng, 1.2, 1.5));
      batch.add('cloth', UNIT_BOX, at, { color: rng() < 0.5 ? colour('#efe8d8') : pick(rng, DYES).clone().lerp(colour('#efe8d8'), 0.3) });
    }
  });
}

/** Rope between forked poles, along the river, hung with the day's wash: as good as a wall to a man behind it. */
function washLine(kit: CityKit, x: number, z: number, length: number, rng: Rng): void {
  const base = place(x, 0, z, -Math.PI / 2);
  for (const s of [-1, 0, 1]) kit.solid(cs(x, 0, z + (s * length) / 2, 0.1, 2.15, 0.1), 'wood', '#8f6f50', { tag: 'pole' });
  kit.collide(cs(x, 0.3, z, 0.12, 1.6, length), 'screen');
  kit.deco((batch) => {
    batch.add('plain', UNIT_BOX, base.clone().multiply(place(0, 2.02, 0, 0, length, 0.02, 0.02)), { color: colour('#8a7658') });
    for (let u = -length / 2 + 0.5; u < length / 2 - 0.4;) {
      const w = range(rng, 0.55, 1.15);
      const color = rng() < 0.55 ? colour('#efe6d2') : pick(rng, DYES).clone().lerp(colour('#efe6d2'), 0.35);
      wash(batch, base.clone().multiply(place(u, 2.02 - 0.12 * (1 - (2 * u / length) ** 2), 0)), w, range(rng, 0.8, 1.7), color, rng);
      u += w + range(rng, 0.05, 0.35);
    }
  });
}

/** One wet length over the rope: gathered at the top, folded, a little blown, its hem never level. */
function wash(batch: Batcher, at: Matrix4, w: number, h: number, color: Color, rng: Rng): void {
  const cloth = new PlaneGeometry(w, h, 8, 3).translate(0, -h / 2, 0);
  const p = cloth.getAttribute('position');
  const [folds, lean, phase] = [range(rng, 2, 4), range(rng, -0.16, 0.16), rng() * 6];
  for (let i = 0; i < p.count; i++) {
    const down = -p.getY(i) / h;
    p.setXYZ(i, p.getX(i) * (0.9 + 0.1 * down), p.getY(i) * (1 + 0.06 * Math.sin(p.getX(i) * 5 + phase)), Math.sin((p.getX(i) / w) * folds * Math.PI * 2 + phase) * (0.02 + 0.05 * down) + lean * down * down);
  }
  cloth.computeVertexNormals();
  batch.add('cloth', cloth, at, { color });
}

/** Four poles with a net looped between them in long slack swags. */
function netRack(kit: CityKit, x: number, z: number, rng: Rng): void {
  for (let i = 0; i < 4; i++) kit.solid(cs(x + i * 1.5 - 2.2, 0, z, 0.09, 1.9 + (i % 2) * 0.2, 0.09), 'wood', '#8a6a4c', { tag: 'pole' });
  kit.deco((batch) => {
    for (let i = 0; i < 3; i++) for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
      const [from, drop] = [i * 1.5 - 2.2, 0.16 + k * 0.17];
      const at = place(x + from + (s < 0 ? 0.375 : 1.125), 1.78 - drop * 0.9 - 0.12, z + range(rng, -0.03, 0.03)).multiply(new Matrix4().makeRotationZ(s * 0.3));
      batch.add('sacking', UNIT_BOX, at.multiply(place(0, 0, 0, 0, 0.8, 0.03, 0.02)), { color: colour('#7d7258') });
    }
  });
}

function boatKeelUp(kit: CityKit, x: number, z: number): void {
  for (const s of [-1, 1]) kit.solid(cs(x, 0, z + s * 1.5, 1.5, 0.35, 0.25), 'timber', '#7a5c40', { tag: 'trestle' });
  kit.collide(cs(x, 0, z, 1.1, 0.95, 4.6), 'boat');
  kit.deco((batch) => {
    batch.add('wood', KEEL, place(x, 0.34, z, 0, 1.35, 1.3, 6), { color: colour('#6b4d36') });
    batch.add('wood', UNIT_BOX, place(x, 0.95, z, 0, 0.09, 0.09, 4.6), { color: colour('#4e3a2a') });
    // The pitch pot, on its own small fire.
    batch.add('plain', UNIT_CYLINDER, place(x + 1.6, 0.2, z + 0.4, 0, 0.45, 0.35, 0.45), { color: colour('#2f2a26') });
    for (let i = 0; i < 3; i++) batch.add('dirt', UNIT_BOX, place(x + 1.6 + Math.cos(i * 2.1) * 0.24, 0, z + 0.4 + Math.sin(i * 2.1) * 0.24, i, 0.2, 0.22, 0.2), { color: colour('#8c6a50') });
  });
}
