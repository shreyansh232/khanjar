// The corner between the ghat, the river tower and the city wall. A man running from a fight along the steps gets into
// whatever a body fits into, so the path finder must be able to lead him out of every such spot.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pathfinderFor } from '../../ai/pathfinder';
import { PathSearch } from '../../ai/pathSearch';
import { CollisionWorld } from '../../core/collision';
import { addLayoutColliders } from '../colliders';

const BODY = { radius: 0.3, height: 1.8 };
/** On the terrace of the ghat. */
const TERRACE = { x: -173.2, y: 2.7, z: 123.5 };

describe('the north end of the ghat', () => {
  it('has no spot a body fits into and cannot be led out of', () => {
    const world = new CollisionWorld();
    addLayoutColliders(world);
    const grid = pathfinderFor(world).grid;
    grid.refresh();
    const stranded: string[] = [];
    for (let x = -185.5; x <= -183; x += 0.25) {
      for (let z = 133.2; z <= 135.6; z += 0.2) {
        const at = new Vector3(x, world.groundAt(x, z, 0.6, BODY.radius), z);
        // Whether a body can stand here at all: one that has to be pushed aside does not fit.
        const fitted = at.clone();
        world.move(fitted, new Vector3(), BODY.radius, BODY.height);
        if (fitted.distanceTo(at) > 1e-3 || world.colliders.some(({ box }) => box.max.y > at.y + 0.45 && box.min.y < at.y + BODY.height
          && x + BODY.radius > box.min.x && x - BODY.radius < box.max.x && z + BODY.radius > box.min.z && z - BODY.radius < box.max.z)) continue;
        if (!new PathSearch(grid, grid.settle(at), TERRACE, 200_000).run(1e9)!.reached) stranded.push(`${x.toFixed(2)}, ${z.toFixed(1)}`);
      }
    }
    expect(stranded).toEqual([]);
  });
});
