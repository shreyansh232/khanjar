// The west road where it leaves the city: a small toll post of brick and tile with the clerk's verandah, a counterpoised
// bar across the way, and this morning's carts drawn up nose to tail on the far side waiting to be let in. The carts, a
// bank and a ditch are what stop anyone going on.
import { ConeGeometry, Matrix4 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { createRng, range } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { archRow } from './parts';
import { sack } from '../props';
import { bullockCart, haystack } from './yard';

const HIP = new ConeGeometry(0.72, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);

/** `x` is the city's edge; the road runs west between `from` and `to`. */
export function tollGate(kit: CityKit, x: number, from: number, to: number): void {
  const mid = (from + to) / 2;
  post(kit, x - 5.6, to + 3.6);
  bar(kit, x - 1.4, from + 0.8, to - 0.8);
  bullockCart(kit, x + 2.6, mid - 2.6, 'x', -1, 'sacks', true);
  bullockCart(kit, x + 3.4, mid + 1.4, 'x', -1, 'hay', true);
  bullockCart(kit, x + 9.4, mid - 1, 'x', -1, 'sacks', true);
  for (const z of [from - 0.6, to + 0.6]) pillar(kit, x - 0.4, z);
  kit.collide([x - 0.7, 0, from - 0.4, x + 0.4, 1.6, to + 0.4], 'toll');
  haystack(kit, x - 4.4, from - 3, 1.4, 3);
  // Goods set down to be counted.
  const rng = createRng(1601);
  kit.solid(cs(x - 5.4, 0, from + 1.4, 2.6, 0.72, 1.6), 'sacking', '#c2a77a', { tag: 'bales' });
  kit.solid(cs(x - 5.7, 0.72, from + 1.4, 1.5, 0.66, 1.3), 'sacking', '#d1ba8e', { tag: 'bales' });
  kit.deco((batch) => { for (let i = 0; i < 7; i++) sack(batch, place(x - 3.4, 0, from + 1.8), range(rng, -0.9, 0.9), i > 4 ? 0.34 : 0, range(rng, -0.7, 0.7), rng); });
}

/** One room and a verandah on three arches, under a hipped roof of country tile. */
function post(kit: CityKit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 7, 0.42, 5.4), 'brick', '#e8cdb8', { tag: 'toll-post' });
  kit.solid(cs(x, 0.42, z + 0.9, 6, 2.7, 3.2), 'plaster', '#e6cfa6', { tag: 'toll-post', grime: 0.8 });
  archRow(kit, { side: 's', line: z - 0.7, from: x - 3, to: x + 3, y: 0.42, bay: 2, open: 1.05, spring: 1.35, color: '#e6cfa6', trim: STONE.red, shade: 'interior' });
  for (const u of [-2.9, -0.95, 0.95, 2.9]) kit.solid(cs(x + u, 0.42, z - 2.35, 0.2, 2.2, 0.2), 'timber', '#8f7052', { tag: 'pole' });
  kit.skin(cs(x, 2.55, z - 2.35, 6.4, 0.16, 0.2), 'timber', '#8f7052');
  kit.deco((batch) => {
    batch.add('tiles', HIP, place(x, 3.02, z + 0.9, 0, 7.2, 1.5, 4.4), { color: colour('#b8714a') });
    const lean = place(x, 2.66, z - 1.6).multiply(new Matrix4().makeRotationX(0.2));
    batch.add('thatch', UNIT_BOX, lean.multiply(place(0, 0, 0, 0, 7, 0.14, 2.3)), { color: colour('#b9a26c') });
  });
  kit.collide(cs(x, 3.12, z + 0.9, 4.8, 0.8, 2.4), 'toll-post');
  // The clerk's low desk and his cushion.
  kit.skin(cs(x - 1.6, 0.42, z - 1.6, 1.5, 0.03, 1.2), 'carpet', '#cfc0b8');
  kit.skin(cs(x - 1.6, 0.45, z - 1.9, 0.7, 0.26, 0.4), 'wood', '#8a5f40');
}

/** A trimmed trunk on a forked post with a stone lashed to its heel, let down across the road. */
function bar(kit: CityKit, x: number, z0: number, z1: number): void {
  kit.solid(cs(x, 0, z1, 0.34, 1.35, 0.34), 'timber', '#7d6146', { tag: 'toll' });
  kit.solid(cs(x, 0, z0, 0.3, 1, 0.3), 'timber', '#7d6146', { tag: 'toll' });
  kit.deco((batch) => {
    const lie = place(x, 1.06, z0 - 0.5).multiply(new Matrix4().makeRotationX(Math.PI / 2));
    batch.add('bark', UNIT_CYLINDER, lie.multiply(place(0, 0, 0, 0, 0.19, z1 - z0 + 2, 0.19)), { color: colour('#a68d74') });
    batch.add('sandstone', UNIT_BOX, place(x, 0.72, z1 + 1.2, 0.2, 0.5, 0.42, 0.5), { color: colour(STONE.deep) });
  });
  kit.collide([x - 0.12, 0, z0, x + 0.12, 1.2, z1], 'toll');
}

function pillar(kit: CityKit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 1.1, 2.6, 1.1), 'brick', '#ecd4c2', { tag: 'toll' });
  kit.skin(cs(x, 2.6, z, 1.4, 0.16, 1.4), 'sandstone', STONE.buff);
  kit.skin(cs(x, 2.76, z, 0.7, 0.45, 0.7), 'plaster', '#e6cfa6', { round: true });
}
