// What grows on the outside of a house: a cookshed, a store, a stall for the cow. Low enough to pull up onto, and they
// break the straight foot of every wall. Placed after the scenery, only where no lane, gathering or beat needs the room.
import { Matrix4 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { createRng, hashSeed, pick, range, type Rng } from '../rand';
import { UNIT_BOX } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { AGRA_HOUSES } from './districts';
import { houseFaces } from './houseFaces';
import { vacant } from './lanes';
import { OUTWARD, type Rect, type Side } from './types';

/** Eaves height: a runner's step up, and under the first sunshade. */
const EAVES = 2.2;
/** Clear ground kept beyond a shed. */
const PASS = 1.5;

export function addSheds(kit: CityKit): void {
  for (const h of AGRA_HOUSES) {
    for (const face of houseFaces(h)) {
      const rng = createRng(hashSeed(`${h.id}:${face.side}:shed`));
      if (h.shops.includes(face.side) || face.width < 7 || rng() > 0.6) continue;
      const [wide, deep] = [range(rng, 2.4, 3.8), range(rng, 1.5, 2.2)];
      const u = (rng() < 0.5 ? -1 : 1) * (face.width / 2 - wide / 2 - range(rng, 0.2, 0.8));
      const n = OUTWARD[face.side];
      const at = (a: number, b: number): [number, number] => [face.origin.x + face.along.x * a + n.x * b, face.origin.z + face.along.z * a + n.z * b];
      const [ax, az] = at(u - wide / 2, 0.02);
      const [bx, bz] = at(u + wide / 2, deep);
      const [cx, cz] = at(u + wide / 2, deep + PASS);
      const rect: Rect = [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
      if (!vacant(kit, [Math.min(ax, cx) - 0.1, Math.min(az, cz) - 0.1, Math.max(ax, cx) + 0.1, Math.max(az, cz) + 0.1])) continue;
      shed(kit, rect, face.side, rng);
    }
  }
}

function shed(kit: CityKit, [x0, z0, x1, z1]: Rect, side: Side, rng: Rng): void {
  const n = OUTWARD[side];
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [wide, deep] = n.x !== 0 ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const mat = pick(rng, ['plaster', 'brick', 'plaster'] as const);
  kit.solid([x0, 0, z0, x1, EAVES, z1], mat, mat === 'brick' ? '#dfab8a' : pick(rng, ['#cfa877', '#dcc096', '#c99f70']), { tag: 'shed', grime: 1 });
  const front = place(x, 0, z, Math.atan2(n.x, n.z)).multiply(place(0, 0, deep / 2));
  const thatched = rng() < 0.5;
  kit.deco((batch) => {
    // The roof falls away from the house; its low edge is what a hand finds first.
    const slope = front.clone().multiply(place(0, EAVES + 0.12, -deep / 2)).multiply(new Matrix4().makeRotationX(0.12));
    batch.add(thatched ? 'thatch' : 'tiles', UNIT_BOX, slope.multiply(place(0, 0, 0.1, 0, wide + 0.4, thatched ? 0.18 : 0.1, deep + 0.35)), { color: colour(thatched ? '#b9a26c' : '#b8714a'), worldUV: true });
    batch.add('dark', UNIT_BOX, front.clone().multiply(place(-wide * 0.18, 0, 0, 0, 0.85, 1.65, 0.03)));
    batch.add('wood', UNIT_BOX, front.clone().multiply(place(-wide * 0.18 - 0.5, 0, 0.12, 0.9, 0.72, 1.6, 0.05)), { color: colour('#7a5a40') });
    for (const u of [-1, 1]) batch.add('timber', UNIT_BOX, front.clone().multiply(place(-wide * 0.18 + u * 0.47, 0, 0.01, 0, 0.1, 1.75, 0.08)), { color: colour('#8f7052') });
    batch.add('dark', UNIT_BOX, front.clone().multiply(place(wide * 0.26, 1.15, 0, 0, 0.4, 0.4, 0.03)));
    batch.add('sandstone', UNIT_BOX, front.clone().multiply(place(wide * 0.26, 1.07, 0, 0, 0.6, 0.08, 0.12)), { color: colour(STONE.buff) });
  });
  if (rng() < 0.5) kit.solid(cs(x + n.x * (deep / 2 + 0.3) + n.z * wide * 0.3, 0, z + n.z * (deep / 2 + 0.3) + n.x * wide * 0.3, 0.5, 0.45, 0.5), 'plaster', '#b57f55', { tag: 'kept', round: true });
}
