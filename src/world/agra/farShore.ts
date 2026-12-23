// Across the water: the gardens and tombs that lined the left bank (Koch and Losty), in their order downstream: the
// Persian gardens, the blue-tiled tomb, the white tomb of I'timad-ud-daula with its red river pavilion, the merchants'
// inn, and the walled moonlight garden facing the great tomb. Scenery only.
import { Color, Group, type Material, type MeshStandardMaterial } from 'three';
import { Batcher, place } from '../batch';
import type { MaterialKey } from '../materials';
import { createRng, range } from '../rand';
import { chhatri } from '../roofs';
import { UNIT_BOX, UNIT_CYLINDER, archPanel, domeGeometry, pishtaq } from '../shapes';
import { farMaterials, thinHaze } from './farMaterials';
import { bankX, inland } from './river';
import { FAR_BANK, TAJ } from './sites';
import { OCTAGON, onionDome } from './forms';
import { addTaj } from './taj';
import { plantFar, type Species, type TreeSpec } from './trees';

const RED = new Color('#ae5a3e');
const BUFF = new Color('#dcb890');
const WHITE = new Color('#fff8ea');
const LIME = new Color('#ead9b6');
const TILE = new Color('#6f9a9c');
const DIM = new Color('#ffffff');
const DOME = domeGeometry(20);
const ONION = onionDome(24);
/** Stretches of the bank drawn, or left out, together, metres: from the city most of it is in view at once. */
const SHORE_PLOT = 240;
const ARCH = { w: 2.2, spring: 2 };
const BAY = archPanel(ARCH.w, ARCH.spring);
const FRAME = pishtaq(ARCH.w, ARCH.spring, 0.5, 0.15);

/** A garden's river front: arcaded wall between two octagonal towers with kiosks. Faces +X, across to the city. */
function riverFront(b: Batcher, z0: number, z1: number, h: number, color: Color): void {
  const x = bankX(FAR_BANK, (z0 + z1) / 2) - 7;
  const mid = (z0 + z1) / 2;
  b.add('sandstone', UNIT_BOX, place(x - 1, -1, mid, 0, 2, h + 1, z1 - z0), { color, worldUV: true });
  b.add('sandstone', UNIT_BOX, place(x - 1, h, mid, 0, 2.3, 0.4, z1 - z0), { color: BUFF });
  for (let z = z0 + 5; z < z1 - 4; z += 3.6) {
    b.add('dark', BAY, place(x + 0.03, 0.8, z, Math.PI / 2), { color: DIM });
    b.add('sandstone', FRAME, place(x, 0.8, z, Math.PI / 2), { color: BUFF });
  }
  for (const z of [z0, z1]) {
    b.add('sandstone', OCTAGON, place(x, -1, z, 0, 6, h + 4, 6), { color, worldUV: true });
    b.add('sandstone', OCTAGON, place(x, h + 2.8, z, 0, 7, 0.4, 7), { color: BUFF });
    chhatri(b, place(x, h + 3.2, z, 0, 2.6, 2.4, 2.6), true);
  }
}

/** I'timad-ud-daula: a low jewel box of white marble with four round towers. */
function whiteTomb(b: Batcher, x: number, z: number): void {
  b.add('sandstone', UNIT_BOX, place(x, 0, z, 0, 32, 1.4, 32), { color: RED });
  b.add('marble', UNIT_BOX, place(x, 1.4, z, 0, 21, 7.4, 21), { color: WHITE });
  b.add('marble', UNIT_BOX, place(x, 8.8, z, 0, 23, 0.4, 23), { color: BUFF });
  b.add('marble', UNIT_BOX, place(x, 9.2, z, 0, 8.5, 4, 8.5), { color: WHITE });
  b.add('marble', UNIT_BOX, place(x, 13.2, z, 0, 10, 0.35, 10), { color: WHITE });
  b.add('marble', DOME, place(x, 13.5, z, 0, 4.2, 2.6, 4.2), { color: WHITE });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.add('marble', OCTAGON, place(x + sx * 11, 1.4, z + sz * 11, 0, 4.2, 7.6, 4.2), { color: WHITE });
    b.add('marble', UNIT_CYLINDER, place(x + sx * 11, 9, z + sz * 11, 0, 3.6, 5, 3.6), { color: WHITE });
    chhatri(b, place(x + sx * 11, 14, z + sz * 11, 0, 2.1, 1.8, 2.1), true);
  }
  for (const u of [-6, 0, 6]) b.add('dark', BAY, place(x + 10.54, 1.5, z + u, Math.PI / 2, 1.3, 1.3, 1), { color: DIM });
}

/** The red pavilion that stands between that tomb and the water. */
function redPavilion(b: Batcher, x: number, z: number): void {
  b.add('sandstone', UNIT_BOX, place(x, 0, z, 0, 9, 11, 24), { color: RED, worldUV: true });
  b.add('sandstone', UNIT_BOX, place(x, 11, z, 0, 10.4, 0.5, 25.4), { color: BUFF });
  for (const [u, s] of [[-8, 1.5], [0, 2.3], [8, 1.5]] as const) b.add('marble', FRAME, place(x + 4.5, 2.4, z + u, Math.PI / 2, s, s, 1), { color: WHITE });
  for (const [u, s] of [[-8, 1.5], [0, 2.3], [8, 1.5]] as const) b.add('dark', BAY, place(x + 4.55, 2.4, z + u, Math.PI / 2, s, s, 1), { color: DIM });
  for (const u of [-10, 10]) for (const t of [-3, 3]) chhatri(b, place(x + t, 11.5, z + u, 0, 1.7, 1.6, 1.7), true);
}

/** Afzal Khan's tomb, faced all over with glazed tile, under a round-shouldered dome. */
function tiledTomb(b: Batcher, x: number, z: number): void {
  b.add('plaster', UNIT_BOX, place(x, 0, z, 0, 23, 15, 23), { color: TILE });
  b.add('sandstone', UNIT_BOX, place(x, 15, z, 0, 23.6, 0.7, 23.6), { color: BUFF });
  for (const [u, s] of [[-7.4, 1.6], [0, 2.7], [7.4, 1.6]] as const) {
    b.add('dark', BAY, place(x + 11.55, 0.6, z + u, Math.PI / 2, s, s, 1), { color: DIM });
    b.add('plaster', FRAME, place(x + 11.5, 0.6, z + u, Math.PI / 2, s, s, 1), { color: new Color('#d9b45e') });
  }
  b.add('plaster', UNIT_CYLINDER, place(x, 15.6, z, 0, 15, 3.2, 15), { color: TILE });
  b.add('plaster', DOME, place(x, 18.6, z, 0, 7.6, 6.6, 7.6), { color: TILE.clone().multiplyScalar(1.1) });
}

/** Low flat roofs and a long arcade: the merchants' inn Nur Jahan built, and the traders' town round it. */
function merchantTown(b: Batcher): void {
  const rng = createRng(1625);
  for (let i = 0; i < 34; i++) {
    const z = range(rng, -52, 26);
    const x = bankX(FAR_BANK, z) - range(rng, 16, 62);
    const [w, d, h] = [range(rng, 6, 12), range(rng, 6, 12), range(rng, 3.4, 7.5)];
    b.add('plaster', UNIT_BOX, place(x, 0, z, 0, w, h, d), { color: LIME.clone().multiplyScalar(range(rng, 0.8, 1.05)), grime: 0.5 });
    b.add('plaster', UNIT_BOX, place(x, h, z, 0, w + 0.3, 0.3, d + 0.3), { color: BUFF });
    for (let u = -d / 2 + 1.6; u < d / 2 - 1; u += 2.6) b.add('dark', UNIT_BOX, place(x + w / 2, h * 0.55, z + u, 0, 0.1, 1, 0.7), { color: DIM });
  }
}

function plantBank(): TreeSpec[] {
  const rng = createRng(1638);
  const trees: TreeSpec[] = [];
  while (trees.length < 190) {
    const z = range(rng, -215, 235);
    const x = range(rng, -470, -262);
    const d = inland(x, z);
    const nearTomb = Math.abs(x - TAJ.x) < 66 && z < -172;
    if (d < 11 || x > bankX(FAR_BANK, z) - 10 && z > -100 || nearTomb || (z > 40 && z < 84 && x > -330)) continue;
    const garden = z > 88 || (z < -95 && z > -140);
    const species: Species = rng() < (garden ? 0.3 : 0.1) ? 'cypress' : rng() < 0.22 ? 'palm' : 'neem';
    trees.push({ species, x, z, h: species === 'palm' ? range(rng, 8, 13) : range(rng, 7, 12) });
  }
  // Dark cypresses along the great tomb's own garden, behind and between its red buildings.
  for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1) trees.push({ species: 'neem', x: TAJ.x + i * 7.5, z: TAJ.z - 32 - (i % 2) * 4, h: range(rng, 7, 10) });
  return trees;
}

export function farShore(near: Record<MaterialKey, Material>): Group {
  const batch = new Batcher(SHORE_PLOT);
  addTaj(batch, place(TAJ.x, 0, TAJ.z, 0, TAJ.scale, TAJ.scale, TAJ.scale));
  riverFront(batch, 116, 168, 4, RED);
  riverFront(batch, 186, 236, 4.6, RED);
  batch.add('marble', ONION, place(bankX(FAR_BANK, 142) - 22, 5, 142, 0, 3, 2.6, 3), { color: WHITE });
  tiledTomb(batch, bankX(FAR_BANK, 100) - 26, 100);
  const tomb = bankX(FAR_BANK, 62);
  whiteTomb(batch, tomb - 44, 62);
  redPavilion(batch, tomb - 13, 62);
  riverFront(batch, 40, 84, 3, RED);
  merchantTown(batch);
  const group = new Group();
  group.name = 'world:far-shore';
  batch.build(group, farMaterials(near), false);
  group.add(plantFar(plantBank(), near.bark, (m) => thinHaze(m as MeshStandardMaterial)));
  return group;
}
