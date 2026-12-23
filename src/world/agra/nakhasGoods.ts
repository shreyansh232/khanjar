// What the Nakhas sold besides animals: "tents, cotton goods and many other things" (Pelsaert). South of the pens the
// tent-makers pitch their stock, so a camp stands there every morning; bales, cloth, pots and harness fill the gaps
// between the pens.
import { Matrix4 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { DYES, basket, brassPot, hangingCloth, pot, rolledCarpet, sack } from '../props';
import { createRng, pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import type { CityKit } from './cityKit';
import { marketShade } from './parts';
import { ridgeTent, shamiana, type Tent } from './tents';

/** The camp: no two turned quite alike, a trodden way left between the rows. */
const TENTS: readonly Tent[] = [
  { x: -122.5, z: -112, wide: 3.6, long: 5, high: 2.7, along: 'z', door: 1 }, { x: -116, z: -119.5, wide: 3.2, long: 4.4, high: 2.4, along: 'x', door: 1 },
  { x: -114.6, z: -109.4, wide: 4, long: 5.4, high: 3, along: 'x', door: -1 }, { x: -104.8, z: -120, wide: 3.4, long: 4.6, high: 2.5, along: 'z', door: 1 },
  { x: -80, z: -120.4, wide: 3.6, long: 5.2, high: 2.7, along: 'x', door: 1 }, { x: -70.5, z: -119.6, wide: 3.2, long: 4.2, high: 2.4, along: 'z', door: 1 },
];

export function addNakhasGoods(kit: CityKit): void {
  const rng = createRng(1627);
  for (const t of TENTS) ridgeTent(kit, t, rng);
  shamiana(kit, -92.5, -119, 7, 4.6, 3, 1, rng);
  carpets(kit, -92.5, -119.6, rng);
  // Cotton comes in from the country in pressed bales; buyers walk round them.
  bales(kit, -73, -70.5, [3, 2], 2, rng);
  bales(kit, -76.6, -73.2, [2, 1], 1, rng);
  bales(kit, -64.4, -51.6, [2, 2], 2, rng);
  clothRack(kit, -71.5, -74.2, 3.4, rng);
  clothRack(kit, -64.2, -63.2, 2.8, rng);
  potter(kit, -79, -104.6, rng);
  grain(kit, -114.6, -73.6, rng);
  saddler(kit, -65.6, -72.6, rng);
}

/** Pressed cotton in sacking, roped twice round, stacked with the top layer set back. */
function bales(kit: CityKit, x: number, z: number, [across, deep]: readonly [number, number], layers: number, rng: Rng): void {
  const [w, h, d] = [1.15, 0.72, 0.8];
  for (let layer = 0; layer < layers; layer++) {
    const n = across - layer;
    if (n < 1) break;
    kit.collide(cs(x, layer * h, z, n * w, h, deep * d), 'bale');
    kit.deco((batch) => {
      for (let i = 0; i < n; i++) for (let k = 0; k < deep; k++) {
        const base = place(x + (i - (n - 1) / 2) * w, layer * h, z + (k - (deep - 1) / 2) * d, range(rng, -0.04, 0.04));
        batch.add('sacking', UNIT_BOX, base.clone().multiply(place(0, 0, 0, 0, w - 0.07, h - 0.02, d - 0.06)), { color: colour(pick(rng, ['#e2d3b0', '#d6c49c', '#ebdfc4'])) });
        for (const u of [-0.28, 0.28]) batch.add('sacking', UNIT_BOX, base.clone().multiply(place(u, -0.005, 0, 0, 0.05, h, d - 0.03)), { color: colour('#8a7450') });
      }
    });
  }
}

/** Lengths of printed cotton over a rail, high enough to hide a man behind. */
function clothRack(kit: CityKit, x: number, z: number, length: number, rng: Rng): void {
  kit.collide(cs(x, 0, z, length, 1.9, 0.16), 'screen');
  kit.deco((batch) => {
    const base = place(x, 0, z);
    for (const s of [-1, 1]) batch.add('wood', UNIT_CYLINDER, base.clone().multiply(place((s * length) / 2, 0, 0, 0, 0.09, 2.1, 0.09)), { color: colour('#8f6f50') });
    batch.add('wood', UNIT_BOX, base.clone().multiply(place(0, 1.98, 0, 0, length + 0.3, 0.07, 0.07)), { color: colour('#8f6f50') });
    for (let u = -length / 2 + 0.35; u < length / 2 - 0.2; u += 0.62) for (const s of [-1, 1]) {
      hangingCloth(batch, base, u, 2.02, s * 0.06, 0.6, range(rng, 1.35, 1.85), s > 0 ? 0 : Math.PI, pick(rng, DYES).clone().lerp(colour('#ead9b8'), range(rng, 0.1, 0.45)));
    }
  });
}

/** Rugs rolled and spread under the canopy, and brass for the camp kitchen. */
function carpets(kit: CityKit, x: number, z: number, rng: Rng): void {
  for (const s of [-1, 1]) kit.skin(cs(x + s * 1.6, 0.01, z + 0.4, 2.6, 0.03, 3), 'carpet', pick(rng, ['#e0cfc8', '#cfd4dc', '#dcd0b4']));
  kit.deco((batch) => {
    const base = place(x, 0.03, z);
    for (let i = 0; i < 7; i++) rolledCarpet(batch, base, -2.1 + (i % 4) * 0.1, Math.floor(i / 4) * 0.22, -1.25 + (i % 4) * 0.27, 1.8, rng);
    for (let i = 0; i < 6; i++) brassPot(batch, base, 0.9 + (i % 3) * 0.5, 0, -1.2 + Math.floor(i / 3) * 0.5, range(rng, 0.3, 0.5), rng);
  });
}

/** Water jars set out in rows on straw. */
function potter(kit: CityKit, x: number, z: number, rng: Rng): void {
  kit.collide(cs(x, 0, z, 3.6, 0.45, 2), 'kept');
  kit.deco((batch) => {
    const base = place(x, 0, z, 0.08);
    batch.add('thatch', UNIT_BOX, base.clone().multiply(place(0, 0, 0, 0, 3.9, 0.05, 2.3)), { color: colour('#bda670') });
    for (let i = 0; i < 24; i++) pot(batch, base, -1.6 + (i % 8) * 0.46, 0.04, -0.7 + Math.floor(i / 8) * 0.68, range(rng, 0.38, 0.62), rng);
  });
}

function grain(kit: CityKit, x: number, z: number, rng: Rng): void {
  marketShade(kit, x, z, 3.6, 3, 2.5, rng);
  kit.collide(cs(x, 0, z - 0.7, 2.8, 0.5, 1.2), 'sacks');
  kit.deco((batch) => {
    const base = place(x, 0, z);
    for (let i = 0; i < 10; i++) sack(batch, base, -1.15 + (i % 5) * 0.56, 0, -1 + Math.floor(i / 5) * 0.55, rng);
    for (const u of [-0.8, 0, 0.8]) basket(batch, base, u, 0, 0.6, rng);
  });
}

/** Saddles over a trestle and halters hung from the pole of the awning. */
function saddler(kit: CityKit, x: number, z: number, rng: Rng): void {
  marketShade(kit, x, z, 3, 2.6, 2.4, rng);
  kit.solid(cs(x, 0.75, z - 0.4, 2.4, 0.1, 0.14), 'timber', '#8f7052', { tag: 'trestle' });
  for (const s of [-1, 1]) kit.skin(cs(x + s * 1.05, 0, z - 0.4, 0.08, 0.75, 0.5), 'timber', '#7a5c40');
  kit.deco((batch) => {
    for (const u of [-0.75, 0, 0.75]) {
      const seat = place(x + u, 0.85, z - 0.4);
      batch.add('leather', UNIT_CYLINDER, seat.clone().multiply(place(0, 0.05, -0.3)).multiply(new Matrix4().makeRotationX(Math.PI / 2)).multiply(place(0, 0, 0, 0, 0.5, 0.6, 0.3)), { color: colour(pick(rng, ['#8a4a2c', '#6e3b26', '#a4603a'])) });
      for (const s of [-1, 1]) batch.add('leather', UNIT_BOX, seat.clone().multiply(place(s * 0.24, -0.42, 0, 0, 0.03, 0.5, 0.42)), { color: colour('#7a4028') });
    }
    const line = place(x, 0, z + 1.3);
    for (let i = 0; i < 5; i++) batch.add('leather', UNIT_BOX, line.clone().multiply(place(-1.1 + i * 0.55, 1.45, 0, 0, 0.05, 0.75, 0.02)), { color: colour('#6e3b26') });
  });
}
