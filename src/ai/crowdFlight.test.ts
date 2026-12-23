// A townsman running from trouble with a wall at his back used to run into it, on the spot, until he calmed down.
import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { Crowd } from './crowd';
import { distanceXZ } from './geometry';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const STEP = 1 / 30;

describe('a townsman fleeing into a wall', () => {
  it('turns along it and gets away', () => {
    const collision = new CollisionWorld();
    const crowd = new Crowd({ collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext);
    const [man] = crowd.living;
    const { x, z } = man.position;
    collision.add(new Box3(new Vector3(x - 30, 0, z - 1.5), new Vector3(x + 30, 3, z - 0.5)));
    crowd.panic({ x, z: z + 2 }, 3);
    for (let t = 0; t < 2; t += STEP) {
      pathfinderFor(collision).tick();
      crowd.update(STEP, []);
    }
    // At a run, two seconds is over seven metres.
    expect(distanceXZ(man.position, { x, z })).toBeGreaterThan(4);
  });
});
