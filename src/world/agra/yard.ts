// Working gear of streets, inns and markets: bullock carts with spoked wheels, fences that can run at any angle,
// tethering posts, fodder, haystacks and mud huts under thatch.
import { ConeGeometry, CylinderGeometry, LatheGeometry, Matrix4, TorusGeometry, Vector2, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { sack } from '../props';
import { createRng, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { tint, type CityKit } from './cityKit';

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

/** A country cart. `along` is the axis its shafts lie on; `nose` which way they point. */
export function bullockCart(kit: CityKit, x: number, z: number, along: 'x' | 'z', nose: 1 | -1, load: Load): void {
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

/** Straw stacked for the season: soft, tall, and good to stand behind. */
export function haystack(kit: CityKit, x: number, z: number, r: number, h: number): void {
  kit.deco((batch) => batch.add('thatch', STACK, place(x, 0, z, x, r * 2, h, r * 2), { color: colour('#cfb67c') }));
  kit.collide(cs(x, 0, z, r * 1.7, h * 0.62, r * 1.7), 'haystack');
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
}
