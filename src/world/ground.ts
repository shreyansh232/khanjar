// Streets: red sandstone slabs on the main bazaar street, packed earth everywhere
// else (cross lane, alleys, beyond), with drifts of dust to soften the joins.
import { Color } from 'three';
import { place, type Batcher } from './batch';
import { BUILDINGS } from './layout';
import { createRng, range } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

const EARTH_SIZE = 420;
const STREET = { halfWidth: 4, halfLength: 50 };
const DUST_PATCHES = 240;

export function addGround(batch: Batcher): void {
  batch.add('dirt', UNIT_GROUND, place(0, 0, 0, 0, EARTH_SIZE, 1, EARTH_SIZE), {
    color: new Color('#d8a878'), worldUV: true,
  });
  batch.add('paving', UNIT_GROUND, place(0, 0.006, 0, 0, STREET.halfWidth * 2, 1, STREET.halfLength * 2), {
    color: new Color('#d39a78'), worldUV: true,
  });
  for (const side of [-1, 1]) {
    // Low kerb stones along the shop fronts, below step height.
    batch.add('sandstone', UNIT_BOX, place(side * 3.88, 0, 0, 0, 0.24, 0.05, STREET.halfLength * 2), {
      color: new Color('#b77a5a'), worldUV: true,
    });
  }
  addDust(batch);
}

function addDust(batch: Batcher): void {
  const rng = createRng(1656);
  let placed = 0;
  while (placed < DUST_PATCHES) {
    const x = range(rng, -110, 34);
    const z = range(rng, -46, 46);
    if (insideBuilding(x, z)) continue;
    const size = range(rng, 1.2, 4.5);
    const tone = new Color('#ffffff').multiplyScalar(range(rng, 0.75, 1.1));
    batch.add('dust', UNIT_GROUND, place(x, 0.012 + placed * 0.00005, z, rng() * Math.PI, size, 1, size * range(rng, 0.6, 1.4)), {
      color: tone,
    });
    placed++;
  }
}

function insideBuilding(x: number, z: number): boolean {
  return BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
}
