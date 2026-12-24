// A man who runs from a fight into a passage must be able to walk out of it again. The path finder's half-metre grid
// cannot use a gap much narrower than a metre, so nothing kept by a wall may leave less than that to the house across.
import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../../core/collision';
import { addLayoutColliders } from '../colliders';
import { AGRA_HOUSES } from './districts';
import { footprint } from './types';

/** A thing this close to a house is standing against it, m. */
const AGAINST = 0.2;

/** The clear space from `box` to a house beside it along `axis`: positive towards the far end of the axis, negative towards the near one. */
function gap(box: Box3, house: (typeof AGRA_HOUSES)[number], axis: 'x' | 'z'): number | null {
  const [x0, z0, x1, z1] = footprint(house);
  const [lo, hi, from, to] = axis === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  const other = axis === 'x' ? 'z' : 'x';
  if (to <= box.min[other] || from >= box.max[other]) return null;
  if (lo >= box.max[axis]) return lo - box.max[axis];
  return hi <= box.min[axis] ? hi - box.min[axis] : null;
}

describe('what is kept by a wall', () => {
  it('leaves a metre to walk past it wherever another house stands across the way', () => {
    const world = new CollisionWorld();
    addLayoutColliders(world);
    const kept = world.colliders.filter((c) => c.tag === 'kept' && c.box.min.y === 0);
    const narrow = kept.flatMap(({ box }) => (['x', 'z'] as const).flatMap((axis) => {
      const gaps = AGRA_HOUSES.map((house) => ({ house, by: gap(box, house, axis) })).filter((g) => g.by !== null) as { house: (typeof AGRA_HOUSES)[number]; by: number }[];
      const wall = gaps.find((g) => Math.abs(g.by) < AGAINST);
      if (!wall) return [];
      // The other side of the thing from the wall it stands against.
      return gaps.filter((g) => Math.sign(g.by) !== Math.sign(wall.by) && Math.abs(g.by) >= AGAINST && Math.abs(g.by) < 1)
        .map((g) => `${box.min.x.toFixed(1)}, ${box.min.z.toFixed(1)}: ${Math.abs(g.by).toFixed(2)} m to ${g.house.id}`);
    }));
    expect(kept.length).toBeGreaterThan(50);
    expect(narrow).toEqual([]);
  });
});
