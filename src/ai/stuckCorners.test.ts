// Two places in the fort where a guard used to walk to and fro for good: the planner's way was clear from its own
// corners and by its own samples, but not from where the guard's short steps had put him.
import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { Body } from './body';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const ctx = { camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
const STEP = 1 / 30;

type Point = [x: number, y: number, z: number];

/** How far short of `goal` a guard put at `from` still is after `seconds` of making for it, m. */
function short(from: Point, goal: Point, seconds: number): number {
  const world = new CollisionWorld();
  addLayoutColliders(world);
  const body = new Body(ctx, 'guard', 1);
  body.place(from[0], from[2], 0, from[1]);
  const [x, y, z] = goal;
  for (let t = 0; t < seconds; t += STEP) {
    pathfinderFor(world).tick();
    body.fall(world, STEP);
    body.navigate(world, { x, y, z }, 1.6, STEP);
  }
  return Math.hypot(body.position.x - x, body.position.y - y, body.position.z - z);
}

describe('a guard going back to his round', () => {
  it('strides the slot between two roofs of the east range and climbs back to the wall', () => {
    expect(short([-84.1, 6, -19.41], [-76, 14, 20], 45)).toBeLessThan(1);
  });

  it('gets off the head of the north stair on to the wall walk', () => {
    expect(short([-113.8, 13.2, 25.7], [-118, 14, 28], 15)).toBeLessThan(1);
  });
});
