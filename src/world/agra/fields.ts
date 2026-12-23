// Draws the farmed land: the walkable fields south-west of the city with a mud village, a bullock-worked well and crops
// that stand waist high; and beyond the walls the same land going on to the haze, laid out in countryside.ts.
import { BufferAttribute, BufferGeometry, Group, Matrix4, type Material, type Mesh } from 'three';
import { Batcher, place } from '../batch';
import { colour, cs } from '../fortKit';
import type { Vec2 } from '../layout';
import type { MaterialKey } from '../materials';
import { createRng, range } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { CityKit } from './cityKit';
import type { CropSpec } from './crops';
import { HAMLETS, farFields, patchwork, type Crop, type Field } from './countryside';
import { TRACKS } from './roads';
import { treeSeat } from './square';
import { drawSuburbs } from './suburbs';
import type { TreeSpec } from './trees';
import { FIELD_PATHS } from './westside';
import { bullockCart, fence, fodder, haystack, mudHut, trough } from './yard';

const LOOK: Record<Crop, { mat: MaterialKey; tones: readonly [string, string] }> = {
  wheat: { mat: 'turf', tones: ['#93a856', '#83974c'] }, greens: { mat: 'turf', tones: ['#768c48', '#6a7e42'] },
  mustard: { mat: 'turf', tones: ['#c9b440', '#b3a346'] }, plough: { mat: 'dirt', tones: ['#a5774c', '#8f6540'] },
  stubble: { mat: 'dirt', tones: ['#d2b478', '#c5a56a'] }, fallow: { mat: 'dirt', tones: ['#c29a6a', '#b99062'] },
};
const FLAT = new Matrix4();

/** A field as furrow strips `pitch` metres wide, alternating two tones along its longer side. */
function drawField(batch: Batcher, { corners: [a, b, c, d], crop }: Field, y: number, pitch: number): void {
  const { mat, tones } = LOOK[crop];
  const count = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / pitch));
  const at = (from: Vec2, to: Vec2, t: number): Vec2 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  for (const [i, tone] of tones.entries()) {
    const points: number[] = [];
    for (let k = i; k < count; k += 2) {
      const [p, q, r, s] = [at(a, b, k / count), at(a, b, (k + 1) / count), at(d, c, (k + 1) / count), at(d, c, k / count)];
      for (const [x, z] of [p, q, r, p, r, s]) points.push(x, y, z);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    g.computeVertexNormals();
    batch.add(mat, g, FLAT, { color: colour(tone), worldUV: true });
  }
}

/** A beaten track along a bent line. */
function drawTrack(batch: Batcher, points: readonly Vec2[], width: number, y: number): void {
  points.slice(1).forEach(([bx, bz], i) => {
    const [ax, az] = points[i];
    const length = Math.hypot(bx - ax, bz - az) + width * 0.5;
    const base = place((ax + bx) / 2, y - 0.1 + i * 0.004, (az + bz) / 2, Math.atan2(bx - ax, bz - az));
    batch.add('dirt', UNIT_BOX, base.clone().multiply(place(0, 0, 0, 0, width, 0.1, length)), { color: colour('#dcb98c') });
    for (const s of [-1, 1]) batch.add('dirt', UNIT_BOX, base.clone().multiply(place(s * width * 0.2, 0.005, 0, 0, 0.35, 0.1, length)), { color: colour('#c79c6c') });
  });
}

// --- the fields inside the walls -------------------------------------------------------------------------------

const VILLAGE: Vec2 = [57, -69];
const WELL: Vec2 = [79, -86];

const onPath = (x: number, z: number, margin: number): boolean => FIELD_PATHS.some((path) => path.some((b, i) => {
  if (i === 0) return false;
  const a = path[i - 1];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)));
  return Math.hypot(x - a[0] - (b[0] - a[0]) * t, z - a[1] - (b[1] - a[1]) * t) < 1.1 + margin * 0.35;
}));
const NEAR_FIELDS = patchwork([36.5, -124, 98, -49], 8.8, 1658, (x, z, margin) =>
  Math.hypot(x - VILLAGE[0], z - VILLAGE[1]) < 10.5 + margin * 0.3 || Math.hypot(x - WELL[0], z - WELL[1]) < 4.4 + margin * 0.3 || onPath(x, z, margin));

export function addFields(kit: CityKit): void {
  kit.deco((batch) => {
    for (const f of NEAR_FIELDS) drawField(batch, f, 0.03, 0.8);
    for (const path of FIELD_PATHS) drawTrack(batch, path, 2, 0.035);
  });
  village(kit);
  bullockWell(kit, WELL);
}

/** An old pipal at the village, trees on the banks. */
export const FIELD_TREES: readonly TreeSpec[] = [
  { species: 'pipal', x: VILLAGE[0] + 1.6, z: VILLAGE[1] + 1.2, h: 11 }, { species: 'mango', x: 44, z: -86, h: 8 }, { species: 'palm', x: 80.4, z: -80.8, h: 10 },
  { species: 'palm', x: 81.8, z: -82, h: 8.4 }, { species: 'neem', x: 93, z: -84, h: 8.5 }, { species: 'neem', x: 66, z: -108, h: 9 }, { species: 'neem', x: 91, z: -55, h: 7.5 },
];

/** Crops as plants, in the furrows of the walkable fields. */
export function fieldCrops(): CropSpec[] {
  const rng = createRng(1659);
  const plants: CropSpec[] = [];
  for (const { corners: [a, b, c, d], crop } of NEAR_FIELDS) {
    if (crop !== 'wheat' && crop !== 'mustard' && crop !== 'greens') continue;
    const [across, along] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1])];
    for (let u = 0.4; u < across - 0.3; u += 0.8) for (let v = 0.35; v < along - 0.3; v += 0.62) {
      const [s, t] = [(u + range(rng, -0.1, 0.1)) / across, (v + range(rng, -0.14, 0.14)) / along];
      const x = (a[0] * (1 - s) + b[0] * s) * (1 - t) + (d[0] * (1 - s) + c[0] * s) * t;
      const z = (a[1] * (1 - s) + b[1] * s) * (1 - t) + (d[1] * (1 - s) + c[1] * s) * t;
      plants.push({ species: crop === 'mustard' ? 'mustard' : 'wheat', x, z, h: crop === 'mustard' ? range(rng, 0.85, 1.25) : range(rng, 0.36, 0.55) });
    }
  }
  return plants;
}

/** Huts drawn round a tree, their doors to it; fodder, fuel and a cart between. */
function village(kit: CityKit): void {
  const [x, z] = VILLAGE;
  mudHut(kit, x - 6.6, z + 3.4, 4.4, 3.6, 'e');
  mudHut(kit, x - 6.2, z - 3.6, 3.8, 3.2, 'e');
  mudHut(kit, x + 0.6, z + 7.6, 5, 3.4, 's');
  mudHut(kit, x + 7.6, z + 2.6, 3.6, 4.2, 'w');
  mudHut(kit, x + 6.4, z - 8.4, 4, 3.4, 'n');
  treeSeat(kit, x + 1.6, z + 1.2);
  haystack(kit, x + 5.8, z + 9.6, 1.3, 2.9);
  haystack(kit, x + 11.6, z - 9, 1.6, 3.5);
  bullockCart(kit, x + 4.6, z + 6, 'z', 1, 'empty');
  kit.beast('zebu', x - 10.8, z + 1.4, 2.2);
  kit.beast('zebu', x + 8.6, z + 6.8, 4.6);
  const rng = createRng(5);
  fodder(kit, x - 10.4, z + 3, rng);
  fodder(kit, x + 7.2, z + 6.6, rng);
  trough(kit, x - 2.4, z - 7.6, 'x', 2.4);
  fence(kit, [[x - 9, z + 6.4], [x - 9.6, z - 6.8], [x - 5.4, z - 9.4]], 1.05);
}

/** Leather bag, pulley and ramp: two bullocks walk down the slope and the water comes up (Babur describes it at Agra). */
function bullockWell(kit: CityKit, [x, z]: Vec2): void {
  kit.solid(cs(x, 0, z, 3.4, 0.7, 3.4), 'brick', '#ecd4c2', { tag: 'well' });
  kit.skin(cs(x, 0.71, z, 1.9, 0.02, 1.9), 'dark', '#ffffff', { round: true });
  for (const s of [-1, 1]) kit.solid(cs(x - 0.9, 0.7, z + s * 1.2, 0.26, 2, 0.26), 'timber', '#8f7052', { tag: 'well' });
  kit.skin(cs(x - 0.9, 2.55, z, 0.2, 0.2, 2.9), 'timber', '#8f7052');
  kit.deco((batch) => batch.add('wood', UNIT_CYLINDER, place(x - 0.9, 2.65, z + 0.12, 0).multiply(new Matrix4().makeRotationX(-Math.PI / 2)).multiply(place(0, 0, 0, 0, 0.7, 0.24, 0.7)), { color: colour('#8d7253') }));
  kit.skin(cs(x - 0.9, 1.5, z, 0.46, 0.5, 0.46), 'leather', '#7d5236', { round: true });
  kit.solid([x - 4.6, 0, z + 2.4, x - 1.7, 0.4, z + 5.2], 'brick', '#e8cdb8', { tag: 'tank' });
  kit.pool([x - 4.3, z + 2.7, x - 2, z + 4.9], 0.41);
  kit.beast('zebu', x + 4.4, z - 0.55, Math.PI / 2);
  kit.beast('zebu', x + 4.4, z + 0.55, Math.PI / 2);
  kit.skin([x - 0.6, 2.5, z - 0.02, x + 3.4, 2.54, z + 0.02], 'sacking', '#b39a6a');
}

// --- beyond the walls ------------------------------------------------------------------------------------------

/** Trees on the banks of far fields, groves by the hamlets. */
export function farPlants(): TreeSpec[] {
  const rng = createRng(1661);
  const banks = farFields().flatMap(({ corners }): TreeSpec[] => (rng() < 0.34 ? [{ species: rng() < 0.16 ? 'palm' : 'neem', x: corners[0][0] - 0.6, z: corners[0][1] - 0.6, h: range(rng, 6, 10) }] : []));
  const groves = HAMLETS.flatMap(({ at: [x, z] }) => Array.from({ length: 9 }, (_, i): TreeSpec => {
    const a = (i / 9) * Math.PI * 2 + range(rng, -0.2, 0.2);
    const r = range(rng, 11, 17);
    return { species: i % 4 === 1 ? 'palm' : 'neem', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, h: range(rng, 7, 11) };
  }));
  return [...banks, ...groves];
}

/** Far land is so thin that one mesh for each material costs less than leaving parts of it out: a plot as wide as the country, metres. */
const FAR_PLOT = 4000;

/** Suburbs, fields, tracks and hamlets nobody walks to: no colliders, no shadows cast, lit and hazed like everything else. */
export function farLand(materials: Record<MaterialKey, Material>): Group {
  const batch = new Batcher(FAR_PLOT);
  drawSuburbs(batch);
  farFields().forEach((f, i) => drawField(batch, f, 0.12 + (i % 3) * 0.01, 3.2));
  for (const t of TRACKS) drawTrack(batch, t.points, t.width, 0.2);
  const kit = new CityKit(); // for its makers only: never given to the collision world
  const rng = createRng(1662);
  for (const { at: [x, z], huts, tank } of HAMLETS) {
    for (let i = 0; i < huts; i++) {
      const a = (i / huts) * Math.PI * 2;
      const r = range(rng, 5.5, 9.5);
      mudHut(kit, x + Math.cos(a) * r, z + Math.sin(a) * r, range(rng, 3.2, 5.2), range(rng, 3, 4.4), Math.cos(a) > 0 ? 'e' : 'w', false);
    }
    haystack(kit, x + 2, z - 2, 1.6, 3.6);
    if (tank) {
      kit.skin([x + 11, 0, z - 6, x + 21, 0.22, z + 4], 'dirt', '#b08a5e');
      kit.pool([x + 12, z - 5, x + 20, z + 3], 0.24);
    }
  }
  kit.draw(batch);
  const group = new Group();
  group.name = 'world:country';
  batch.build(group, materials, false);
  for (const mesh of group.children as Mesh[]) mesh.receiveShadow = true;
  return group;
}

