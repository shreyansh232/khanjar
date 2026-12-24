// A townsman running from trouble with a wall at his back used to run into it, on the spot, until he calmed down, or
// turn right round and run back between the fighters.
import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { AnimName, GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import type { Body } from './body';
import { Crowd } from './crowd';
import { distanceXZ } from './geometry';
import { pathfinderFor } from './pathfinder';

const STEP = 1 / 30;
/** What each townsman is playing, by his figure. */
const playing = new WeakMap<Object3D, AnimName>();
const character = () => {
  const root = new Object3D();
  return { root, play: (anim: AnimName) => playing.set(root, anim), matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined };
};
const crowdIn = (collision: CollisionWorld): Crowd =>
  new Crowd({ collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext);

/** Lets the crowd run for `seconds`, calling `each` after every frame. */
function live(crowd: Crowd, collision: CollisionWorld, seconds: number, each: () => void = () => undefined): void {
  for (let t = 0; t < seconds; t += STEP) {
    pathfinderFor(collision).tick();
    crowd.update(STEP, []);
    each();
  }
}

describe('a townsman fleeing into a wall', () => {
  it('turns along it and gets away', () => {
    const collision = new CollisionWorld();
    const crowd = crowdIn(collision);
    const [man] = crowd.living;
    const { x, z } = man.position;
    collision.add(new Box3(new Vector3(x - 30, 0, z - 1.5), new Vector3(x + 30, 3, z - 0.5)));
    crowd.panic({ x, z: z + 2 }, 3);
    live(crowd, collision, 2);
    // At a run, two seconds is over seven metres.
    expect(distanceXZ(man.position, { x, z })).toBeGreaterThan(4);
  });

  it('with no way along it either, crouches against it rather than run back at the trouble', () => {
    const collision = new CollisionWorld();
    const crowd = crowdIn(collision);
    const [man] = crowd.living;
    const { x, z } = man.position;
    for (const [x0, z0, x1, z1] of [[x - 2, z - 1.5, x + 2, z - 0.5], [x - 2, z - 1.5, x - 0.5, z + 1], [x + 0.5, z - 1.5, x + 2, z + 1]]) {
      collision.add(new Box3(new Vector3(x0, 0, z0), new Vector3(x1, 3, z1)));
    }
    crowd.panic({ x, z: z + 3 }, 4);
    live(crowd, collision, 2);
    // Still down the alley, no nearer to what he fled than where he stood.
    expect(distanceXZ(man.position, { x, z: z + 3 })).toBeGreaterThan(2.9);
    expect(playing.get((man as unknown as { character: { root: Object3D } }).character.root)).toBe('kneel');
  });
});

describe('a fight in the bazaar street', () => {
  it('sends nobody nearer to it than he was when he began to run', () => {
    const collision = new CollisionWorld();
    addLayoutColliders(collision);
    const crowd = crowdIn(collision);
    const nearer: string[] = [];
    let runners = 0;
    for (let k = 0; k < crowd.living.length; k += 4) {
      for (let way = 0; way < 6; way++) {
        crowd.reset();
        const man = crowd.living[k];
        if (!man) continue; // the people of the quarters come and go
        const { x, z } = man.position;
        const fight = { x: x + Math.sin((way * Math.PI) / 3) * 2, z: z + Math.cos((way * Math.PI) / 3) * 2 };
        const began = new Map<Body, number>(crowd.living.filter((b) => distanceXZ(b.position, fight) <= 9).map((b) => [b, distanceXZ(b.position, fight)]));
        runners += began.size;
        let worst = 0;
        // The alarm comes again every second and a half for as long as they fight.
        for (let round = 0; round < 3; round++) {
          crowd.panic(fight, 9);
          live(crowd, collision, 1.5, () => {
            for (const [body, from] of began) worst = Math.max(worst, from - distanceXZ(body.position, fight));
          });
        }
        if (worst > 0.5) nearer.push(`fight at ${fight.x.toFixed(1)},${fight.z.toFixed(1)}: someone ${worst.toFixed(1)} m nearer`);
      }
    }
    expect(runners).toBeGreaterThan(100);
    expect(nearer).toEqual([]);
  }, 60_000);
});
