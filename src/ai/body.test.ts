import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { Body } from './body';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const ctx = { camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 =>
  new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));

/** Dashes `body` towards (x, z) for `seconds`, with gravity. */
function walk(world: CollisionWorld, body: Body, x: number, z: number, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 60) {
    body.fall(world, 1 / 60);
    body.dash(world, { x, z }, 4, 1 / 60);
  }
}

describe('Body.dash', () => {
  const wall = new CollisionWorld();
  wall.add(box(-20, 0, -2, 20, 14, 2));

  it('stops at the edge of a wall walk and never steps off it', () => {
    const body = new Body(ctx, 'guard', 1);
    body.place(0, 0, 0, 14);
    walk(wall, body, 0, 20, 3);
    expect(body.position.y).toBe(14);
    expect(body.position.z).toBeLessThan(2.2);
  });

  it('slides along an edge toward a goal beyond it', () => {
    const body = new Body(ctx, 'guard', 2);
    body.place(0, 1.5, 0, 14);
    walk(wall, body, 10, 6, 4);
    expect(body.position.x).toBeGreaterThan(8);
    expect(body.position.y).toBe(14);
  });

  it('steps off the flank of a stair the footprint was holding him on', () => {
    const world = new CollisionWorld();
    world.add(box(-5, 0, -5, 5, 7.2, 0));
    world.add(box(0, 0, 0, 2, 8, 2));
    const body = new Body(ctx, 'guard', 3);
    body.place(1, -0.25, 0, 8);
    walk(world, body, -3, -2, 2);
    expect(body.position.x).toBeLessThan(-2);
    expect(body.position.y).toBeCloseTo(7.2);
  });
});

describe('Body.navigate', () => {
  it('sets a body back on the grid when it will not take a walk the planner calls clear', () => {
    const world = new CollisionWorld();
    world.add(box(-20, 0, -20, 20, 14, 20));
    const body = new Body(ctx, 'guard', 4);
    body.place(0, 0, 0, 14);
    vi.spyOn(body, 'dash').mockImplementation(() => undefined);
    for (let t = 0; t < 2.2; t += 1 / 30) body.navigate(world, { x: 10, y: 14, z: 0 }, 4, 1 / 30);
    expect(pathfinderFor(world).balks).toBe(1);
    expect(Math.hypot(body.position.x, body.position.z)).toBeGreaterThan(0.1);
  });
});

describe('a body left in the air', () => {
  it('comes down, whoever it is', () => {
    const world = new CollisionWorld();
    const body = new Body({ ...ctx, collision: world }, 'civilian', 5);
    body.place(0, 0, 0, 1.2);
    for (let t = 0; t < 1; t += 1 / 60) body.update(1 / 60);
    expect(body.position.y).toBe(0);
  });
});
