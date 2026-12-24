// People with a place up on something: after a fright they climb back to it, and are never slid there through its side.
import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { Body } from './body';
import { Ring } from './crowdGroups';
import { distanceXZ } from './geometry';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const STEP = 1 / 30;

/** One person whose place is `place`, put down at `from`, and `seconds` for him to get home. */
function sentHome(collision: CollisionWorld, place: { x: number; z: number; level: number }, from: [number, number, number], seconds: number) {
  const ctx = { collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
  const ring = new Ring(ctx, [{ ...place, facing: 0, seed: 1 }], new Map());
  const man = new Body(ctx, 'civilian', 1);
  ring.fill([man]);
  man.position.set(...from);
  let buried = false;
  for (let t = 0; t < seconds; t += STEP) {
    pathfinderFor(collision).tick();
    ring.update(STEP);
    man.update(STEP);
    buried ||= collision.solidAt(man.position.x, man.position.y + 0.9, man.position.z);
  }
  return { man, buried };
}

describe('a ring up on the ghat', () => {
  it('is climbed back to from the ground below', () => {
    const collision = new CollisionWorld();
    addLayoutColliders(collision);
    const place = { x: -171.9, z: 112.4, level: 2.7 };
    const { man } = sentHome(collision, place, [-171.8, 0, 109.6], 60);
    expect(man.position.y).toBeCloseTo(2.7);
    expect(distanceXZ(man.position, place)).toBeLessThan(1.6);
  });

  it('is not slid into through the side of what it stands on', () => {
    const collision = new CollisionWorld();
    collision.add(new Box3(new Vector3(0, 0, 0), new Vector3(8, 2.7, 8)));
    const { buried } = sentHome(collision, { x: 0.6, z: 4, level: 2.7 }, [-0.6, 0, 4], 3);
    expect(buried).toBe(false);
  });
});
