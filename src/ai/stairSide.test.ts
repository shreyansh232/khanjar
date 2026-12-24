// The side of the ward's north stair, where a guard coming down to a man in the undercroft used to hang for good.
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { NORTH_STAIR } from '../world/fortStair';
import { Body } from './body';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const ctx = { camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
const STEP = 1 / 30;
/** The ground beneath flight B, behind flight A: reached from the landing only by going round. */
const UNDER = { x: -95.2, y: 0, z: 24.5 };

/** A guard stood at (x, y, z), after 12 s of making for the undercroft. */
function chase(x: number, y: number, z: number): Body {
  const world = new CollisionWorld();
  addLayoutColliders(world);
  const body = new Body(ctx, 'guard', 1);
  body.place(x, z, 0, y);
  for (let t = 0; t < 12; t += STEP) {
    pathfinderFor(world).tick();
    body.fall(world, STEP);
    body.navigate(world, UNDER, 3.2, STEP);
  }
  return body;
}

/** How far he is from the man under the stair; the height counts, or standing on the flight above him would do. */
const short = (body: Body): number => body.position.distanceTo(new Vector3(UNDER.x, UNDER.y, UNDER.z));

describe('a guard by the side of a stair', () => {
  it('comes down from the landing and gets in under it', () => {
    expect(short(chase(-99.4, NORTH_STAIR.landing.y, 23.2))).toBeLessThan(1);
  });
});
