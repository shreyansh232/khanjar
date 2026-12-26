// A man on the thatch of the marble yard's sheds stands on what is drawn, not in it: the solid is held against it.
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../../core/collision';
import { Batcher } from '../batch';
import type { BoxSpec } from '../fortLayout';
import { CityKit } from './cityKit';
import { addMarbleYard } from './marbleYard';

const kit = new CityKit();
addMarbleYard(kit);
const collision = new CollisionWorld();
for (const { box: [x0, y0, z0, x1, y1, z1], hit, tag } of kit.pieces) {
  if (hit !== 'none') collision.add(new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)), false, tag);
}
const batch = new Batcher();
kit.draw(batch);
const material = new MeshBasicMaterial({ side: DoubleSide });
const thatch = batch.rest().merged.filter(({ key }) => key === 'thatch').map(({ shape }) => new Mesh(shape, material));

/** How far what he stands on is from the top of the thatch over (x, z), m. */
function off(x: number, z: number): number {
  const top = new Raycaster(new Vector3(x, 4, z), new Vector3(0, -1, 0)).intersectObjects(thatch)[0]?.point.y ?? 0;
  return Math.abs(collision.groundAt(x, z, 3.5) - top);
}

/** The whole plan of each shed: the deepest of the solid pieces that start at the same x. */
function plans(): BoxSpec[] {
  const found = new Map<number, BoxSpec>();
  for (const { box, tag } of kit.pieces) {
    const known = found.get(box[0]);
    if (tag === 'shed-roof' && (!known || box[5] - box[2] > known[5] - known[2])) found.set(box[0], box);
  }
  return [...found.values()];
}

describe('the marble yard’s thatch', () => {
  it('is solid to within 3 cm of what is drawn, from eave to ridge', () => {
    expect(plans()).toHaveLength(2);
    for (const [x0, , z0, x1, , z1] of plans()) {
      let furthest = 0;
      // The thatch ends a little inside the solid's eaves.
      for (let x = x0 + 0.05; x < x1; x += 0.7) for (let z = z0 + 0.13; z < z1 - 0.13; z += 0.05) furthest = Math.max(furthest, off(x, z));
      expect(furthest).toBeLessThanOrEqual(0.03);
    }
  });
});
