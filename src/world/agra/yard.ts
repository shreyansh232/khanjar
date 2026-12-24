// Working gear of streets, inns and markets: bullock carts with spoked wheels, fences that can run at any angle,
// tethering posts, fodder, haystacks and mud huts under thatch.
import { BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { sack } from '../props';
import { createRng, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { tint, type CityKit } from './cityKit';
import { damp, foot, footOfBox, scatter } from './wear';

function wheelGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [new TorusGeometry(0.62, 0.055, 6, 20).toNonIndexed(), new CylinderGeometry(0.12, 0.12, 0.26, 8).rotateX(Math.PI / 2).toNonIndexed()];
  for (let i = 0; i < 6; i++) parts.push(new CylinderGeometry(0.028, 0.036, 1.2, 5).rotateZ((i * Math.PI) / 6).toNonIndexed());
  return mergeGeometries(parts)!.rotateY(Math.PI / 2);
}
const WHEEL = wheelGeometry();
const STACK = new LatheGeometry([[0.48, 0], [0.54, 0.3], [0.5, 0.55], [0.34, 0.82], [0.1, 0.98], [0, 1]].map(([x, y]) => new Vector2(x, y)), 14);
const POLE = new CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0);
const HIP = new ConeGeometry(0.72, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);

export type Load = 'empty' | 'sacks' | 'hay' | 'stone';

/** A country cart. `along` is the axis its shafts lie on; `nose` which way they point; `yoked` with its pair of bullocks. */
export function bullockCart(kit: CityKit, x: number, z: number, along: 'x' | 'z', nose: 1 | -1, load: Load, yoked = false): void {
  const yaw = along === 'z' ? (nose > 0 ? 0 : Math.PI) : nose * (Math.PI / 2);
  const base = place(x, 0, z, yaw);
  const rng = createRng(Math.abs(Math.round(x * 13 + z * 7)));
  const timber = colour('#9b7c5a');
  kit.deco((batch) => {
    const put = (geometry: BufferGeometry, at: Matrix4, hex = timber): void => batch.add('wood', geometry, base.clone().multiply(at), { color: hex });
    put(UNIT_BOX, place(0, 0.72, 0, 0, 1.25, 0.09, 2.6));
    for (const s of [-1, 1]) {
      put(WHEEL, place(s * 0.82, 0.67, -0.2), colour('#7d6146'));
      put(UNIT_BOX, place(s * 0.6, 0.8, 0, 0, 0.06, 0.08, 2.6));
      for (let i = 0; i < 6; i++) put(UNIT_BOX, place(s * 0.6, 0.8, -1.2 + i * 0.48, 0, 0.05, 0.55, 0.05));
      put(UNIT_BOX, place(s * 0.6, 1.3, 0, 0, 0.05, 0.06, 2.6));
      put(UNIT_BOX, place(s * 0.34, 0.7, 2.1).multiply(new Matrix4().makeRotationX(0.16)).multiply(place(0, 0, 0, 0, 0.09, 0.09, 2.6)));
    }
    put(UNIT_BOX, place(0, 0.62, 3.25, 0, 1.5, 0.12, 0.12), colour('#7d6146'));
    if (load === 'sacks') for (let i = 0; i < 9; i++) sack(batch, base, ((i % 3) - 1) * 0.36, 0.8 + Math.floor(i / 6) * 0.36, -0.9 + Math.floor((i % 6) / 3) * 0.7 + range(rng, -0.1, 0.1), rng);
    if (load === 'hay') batch.add('thatch', STACK, base.clone().multiply(place(0, 0.8, 0, 0, 2, 1.9, 3)), { color: colour('#cdb377') });
    if (load === 'stone') batch.add('marble', UNIT_BOX, base.clone().multiply(place(0, 0.81, -0.1, 0.03, 0.95, 0.8, 1.9)), { color: colour('#fbf6ea') });
  });
  if (yoked) for (const s of [-0.6, 0.6]) {
    const [ahead, aside] = [2.45 * nose, s];
    if (along === 'z') kit.beast('zebu', x + aside, z + ahead, yaw);
    else kit.beast('zebu', x + ahead, z + aside, yaw);
  }
  const tall = load === 'hay' ? 2.5 : 1.35;
  kit.collide(along === 'z' ? cs(x, 0, z, 1.8, tall, 2.7) : cs(x, 0, z, 2.7, tall, 1.8), 'cart');
}

/** Split-rail fence through ground points at any angle; solid in short lengths, low enough to vault. */
export function fence(kit: CityKit, points: readonly Vec2[], h = 1.15): void {
  for (let i = 1; i < points.length; i++) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(length / 1.5));
    const yaw = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k < n; k++) {
      const at = (t: number): Vec2 => [ax + (bx - ax) * t, az + (bz - az) * t];
      const [[x0, z0], [x1, z1]] = [at(k / n), at((k + 1) / n)];
      kit.collide([Math.min(x0, x1) - 0.06, 0, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, h, Math.max(z0, z1) + 0.06], 'fence');
      kit.deco((batch) => {
        const wobble = ((k * 7 + i * 3) % 5) * 0.02;
        batch.add('wood', POLE, place(x0, 0, z0, 0, 0.11, h + 0.12 + wobble, 0.11), { color: colour('#8d7253') });
        for (const y of [h * 0.42, h * 0.86]) batch.add('wood', UNIT_BOX, place((x0 + x1) / 2, y + wobble, (z0 + z1) / 2, yaw, 0.07, 0.08, length / n + 0.16), { color: colour('#9a8060') });
      });
    }
  }
}

/** Straw stack: lopsided, combed by the wind, with fodder cut away from one side down to a bench, and wisps trodden round its foot. Hides who lies in it. */
export function haystack(kit: CityKit, x: number, z: number, r: number, h: number): void {
  const rng = createRng(Math.abs(Math.round(x * 31 + z * 17)) + 1);
  const straw = colour('#cfb67c');
  kit.deco((batch) => {
    batch.add('thatch', stackShape(rng), place(x, 0, z, range(rng, 0, Math.PI * 2), r * 2, h, r * 2), { color: straw, grime: 0.7 });
    // What has slid off it lies round its foot.
    for (let i = 0; i < 7; i++) {
      const [a, out] = [range(rng, 0, Math.PI * 2), r * range(rng, 0.95, 1.2)];
      batch.add('thatch', STACK, place(x + Math.cos(a) * out, -0.06, z + Math.sin(a) * out, a, r * range(rng, 0.6, 1), range(rng, 0.2, 0.36), r * range(rng, 0.4, 0.6)), { color: colour('#c2a870') });
    }
  });
  scatter(kit, 'straw', [x - r * 1.5, z - r * 1.5, x + r * 1.5, z + r * 1.5], 9, r, rng);
  foot(kit, x, z, r * 0.95, r * 0.95);
  kit.collide(cs(x, 0, z, r * 1.7, h * 0.62, r * 1.7), 'haystack');
}

/** One unit wide and high. The +X side is cut: sheer from the top down to a bench at a third of the height. */
function stackShape(rng: Rng): BufferGeometry {
  const [rows, around] = [11, 22];
  const lean = [range(rng, -0.06, 0.06), range(rng, -0.06, 0.06)];
  const [p1, p2, p3] = [range(rng, 0, 6), range(rng, 0, 6), range(rng, 0, 6)];
  const width = (y: number): number => (y < 0.3 ? 0.44 + y * 0.28 : 0.524 * Math.sqrt(Math.max(0, 1 - ((y - 0.3) / 0.72) ** 2.1)));
  const position: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const y = row / rows;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const rough = 1 + 0.07 * Math.sin(a * 2 + p1) + 0.05 * Math.sin(a * 5 + p2 + y * 4) + 0.035 * Math.sin(a * 9 + p3 - y * 9);
      const reach = width(y) * rough;
      const cut = y > 0.34 ? 0.13 + 0.02 * Math.sin(a * 7 + p2) : 0.36;
      position.push(Math.min(reach * Math.cos(a), cut) + lean[0] * y * y, y * (1 + 0.04 * Math.sin(a * 3 + p2) * y), reach * Math.sin(a) + lean[1] * y * y);
    }
  }
  const index: number[] = [];
  for (let row = 0; row < rows; row++) for (let i = 0; i < around; i++) {
    const [a, b] = [row * (around + 1) + i, (row + 1) * (around + 1) + i];
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(position, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

/** Heap of cut fodder: low, walked over at its edge. */
export function fodder(kit: CityKit, x: number, z: number, rng: Rng): void {
  kit.deco((batch) => batch.add('thatch', STACK, place(x, -0.1, z, rng() * 3, range(rng, 1.3, 2), range(rng, 0.5, 0.8), range(rng, 1.1, 1.6)), { color: colour('#a9a862') }));
}

/** Mud-walled hut with a steep thatch and a dark doorway: the poor of the city and every village round it. */
export function mudHut(kit: CityKit, x: number, z: number, w: number, d: number, door: 'n' | 's' | 'e' | 'w', solid = true): void {
  const h = 2.1;
  const wall = `#${tint('#c79c6c', 0.94 + ((Math.abs(x * 3 + z) % 7) / 7) * 0.12).getHexString()}`;
  if (solid) kit.solid(cs(x, 0, z, w, h, d), 'plaster', wall, { tag: 'hut', grime: 0.8 });
  else kit.skin(cs(x, 0, z, w, h, d), 'plaster', wall, { grime: 0.8 });
  const [dx, dz] = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[door];
  kit.skin(cs(x + (dx * w) / 2, 0, z + (dz * d) / 2, dx ? 0.05 : 0.85, 1.6, dz ? 0.05 : 0.85), 'dark', '#ffffff');
  kit.deco((batch) => {
    batch.add('thatch', HIP, place(x, h - 0.12, z, 0, w + 1.1, 1.7, d + 1.1), { color: colour('#b8a06c') });
    batch.add('wood', UNIT_CYLINDER, place(x, h + 1.45, z, 0, 0.1, 0.35, 0.1), { color: colour('#8a6a4c') });
  });
  if (solid) kit.collide(cs(x, h, z, w * 0.7, 0.8, d * 0.7), 'hut');
}

/** Clay trough or stone manger, low enough to step onto. */
export function trough(kit: CityKit, x: number, z: number, along: 'x' | 'z', length: number): void {
  const [w, d] = along === 'x' ? [length, 0.7] : [0.7, length];
  kit.solid(cs(x, 0, z, w, 0.5, d), 'brick', '#dcc0a8', { tag: 'trough' });
  kit.pool([x - w / 2 + 0.12, z - d / 2 + 0.12, x + w / 2 - 0.12, z + d / 2 - 0.12], 0.515);
  damp(kit, x, z, w / 2, d / 2);
  footOfBox(kit, x, z, w / 2, d / 2);
}

/** Ground covered (x0, z0, x1, z1) and the height of the eaves. */
export type Shed = readonly [x0: number, z0: number, x1: number, z1: number, eaves: number];

/** Thatch on two rows of rough posts, pitched low; tie rail and floor of straw below. The roof bears a man. */
export function openShed(kit: CityKit, [x0, z0, x1, z1, eaves]: Shed): void {
  const alongX = x1 - x0 > z1 - z0;
  const [length, wide] = alongX ? [x1 - x0, z1 - z0] : [z1 - z0, x1 - x0];
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const bays = Math.round(length / 3);
  for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) {
    const u = -length / 2 + (length * i) / bays;
    const [x, z] = alongX ? [cx + u, cz + (s * wide) / 2] : [cx + (s * wide) / 2, cz + u];
    kit.solid(cs(x, 0, z, 0.2, eaves, 0.2), 'timber', '#8f7052', { tag: 'post' });
  }
  const roof = alongX ? cs(cx, eaves, cz, length + 1.2, 0.22, wide + 1.2) : cs(cx, eaves, cz, wide + 1.2, 0.22, length + 1.2);
  kit.collide(roof, 'shed-roof', 'roof');
  kit.deco((batch) => {
    // Two slopes of thatch drawn a hand's breadth over the solid one, so feet sink into straw rather than float.
    for (const s of [-1, 1]) {
      const pitch = place(cx, eaves + 0.3, cz, alongX ? 0 : Math.PI / 2).multiply(place(0, -0.06, (s * wide) / 4, 0));
      const slope = pitch.clone().multiply(new Matrix4().makeRotationX(s * 0.09));
      batch.add('thatch', UNIT_BOX, slope.multiply(place(0, -0.16, 0, 0, length + 1.3, 0.26, wide / 2 + 0.75)), { color: colour('#b9a26c') });
    }
    batch.add('timber', UNIT_BOX, place(cx, eaves - 0.16, cz, alongX ? 0 : Math.PI / 2, length + 0.4, 0.16, 0.16), { color: colour('#8f7052') });
  });
  scatter(kit, 'straw', [x0, z0, x1, z1], Math.round((length * wide) / 4), 2.8, createRng(Math.abs(Math.round(x0 * 7 + z0))));
  const back = alongX ? cs(cx, 0.75, z0, length, 0.1, 0.1) : cs(x0, 0.75, cz, 0.1, 0.1, length);
  kit.skin(back, 'timber', '#8f7052');
}

/** Round kerb, two brick piers and a beam with a wheel; a bucket always half way up. */
export function well(kit: CityKit, [x, z]: Vec2): void {
  damp(kit, x, z, 3, 3);
  footOfBox(kit, x, z, 3, 3);
  kit.solid(cs(x, 0, z, 6, 0.3, 6), 'sandstone', '#c98a68', { tag: 'well' });
  kit.solid(cs(x, 0.3, z, 3, 0.62, 3), 'brick', '#ecd4c2', { tag: 'well', round: true });
  kit.skin(cs(x, 0.93, z, 2.3, 0.02, 2.3), 'dark', '#ffffff', { round: true });
  for (const s of [-1, 1]) kit.solid(cs(x + s * 1.75, 0.3, z, 0.55, 2.7, 0.55), 'brick', '#e4c9b4', { tag: 'well' });
  kit.skin(cs(x, 2.75, z, 4.2, 0.18, 0.18), 'timber', '#8f7052');
  kit.skin(cs(x, 1.3, z, 0.04, 1.5, 0.04), 'sacking', '#b39a6a');
  kit.skin(cs(x, 1, z, 0.36, 0.36, 0.36), 'leather', '#8a5a3a', { round: true });
}
