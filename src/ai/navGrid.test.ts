import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { NavGrid, type NavPoint } from './navGrid';
import { type Goal, PathSearch, type PathResult } from './pathSearch';
import { PathFollower, Pathfinder } from './pathfinder';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 =>
  new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));

/** A yard walled off at x = 0, with a doorway at z 4..5.4 that `tag`ged door can shut. */
function walledYard(): CollisionWorld {
  const world = new CollisionWorld();
  world.add(box(0, 0, -20, 1, 3, 4));
  world.add(box(0, 0, 5.4, 1, 3, 20));
  for (const z of [-21, 20]) world.add(box(-20, 0, z, 20, 3, z + 1));
  for (const x of [-21, 20]) world.add(box(x, 0, -20, x + 1, 3, 20));
  return world;
}

/** A 0.4 m-rise stair up to a walk 4 m high, open on every side. */
function stairAndWalk(): CollisionWorld {
  const world = new CollisionWorld();
  for (let i = 1; i <= 10; i++) world.add(box(5 + 0.5 * i, 0, -1.25, 5.5 + 0.5 * i, 0.4 * i, 1.25));
  world.add(box(10.5, 0, -1.25, 20, 4, 1.25));
  return world;
}

function solve(world: CollisionWorld, from: NavPoint, goal: Goal): PathResult {
  const search = new PathSearch(new NavGrid(world), from, goal);
  let result: PathResult | null = null;
  while (!result) result = search.run(500);
  return result;
}

/** Walks the returned corners with the grid's own rules: true when every leg is clear. */
function walkable(world: CollisionWorld, from: NavPoint, points: readonly NavPoint[]): boolean {
  const grid = new NavGrid(world);
  let at = from;
  for (const p of points) {
    const y = grid.walk(at, p.x, p.z);
    if (y === null) return false;
    at = { x: p.x, y, z: p.z };
  }
  return true;
}

describe('NavGrid', () => {
  it('blocks walls, climbs steps and refuses drops', () => {
    const grid = new NavGrid(stairAndWalk());
    expect(grid.walk({ x: 0, y: 0, z: 0 }, 14, 0)).toBeCloseTo(4);
    expect(grid.walk({ x: 14, y: 4, z: 0 }, 0, 0)).toBeCloseTo(0);
    expect(grid.walk({ x: 14, y: 4, z: 0 }, 14, 6)).toBeNull();
    expect(grid.walk({ x: 14, y: 0, z: 6 }, 14, 0)).toBeNull();
  });

  it('keeps a whole body clear of a wall, not one ray', () => {
    const world = new CollisionWorld();
    world.add(box(2, 0, 0.2, 3, 3, 4));
    expect(new NavGrid(world).walk({ x: 0, y: 0, z: 0 }, 5, 0)).toBeNull();
    expect(new NavGrid(world).walk({ x: 0, y: 0, z: -0.2 }, 5, -0.2)).toBe(0);
  });

  it('sees one door shut and another open in the same moment', () => {
    const world = new CollisionWorld();
    world.add(box(2, 0, -1, 3, 3, 1), false, 'shut');
    world.add(box(-3, 0, -1, -2, 3, 1), false, 'open');
    const closed = world.remove('open');
    const grid = new NavGrid(world);
    expect(grid.walk({ x: 0, y: 0, z: 0 }, -5, 0)).toBe(0);
    // As many colliders as before, but not the same ones.
    world.remove('shut');
    world.restore(closed);
    grid.refresh();
    expect(grid.walk({ x: 0, y: 0, z: 0 }, -5, 0)).toBeNull();
    expect(grid.walk({ x: 0, y: 0, z: 0 }, 5, 0)).toBe(0);
  });
});

describe('PathSearch', () => {
  it('goes round through the doorway', () => {
    const world = walledYard();
    const from = { x: -10, y: 0, z: -10 };
    const { points, reached } = solve(world, from, { x: 10, y: 0, z: -10 });
    expect(reached).toBe(true);
    expect(points.some((p) => p.z > 4 && p.z < 5.4)).toBe(true);
    expect(walkable(world, from, points)).toBe(true);
    expect(points.length).toBeLessThan(12);
  });

  it('takes the stair up to a goal on the walk, never the drop down', () => {
    const world = stairAndWalk();
    const from = { x: 14, y: 0, z: 6 };
    const { points, reached } = solve(world, from, { x: 16, y: 4, z: 0 });
    expect(reached).toBe(true);
    expect(points.at(-1)?.y).toBeCloseTo(4);
    expect(walkable(world, from, points)).toBe(true);
  });

  it('takes a goal inside something to mean the floor beside it, not a way to the top of it', () => {
    // Just under the edge of the walk's mass and deep in the middle of it, asked for with no height.
    for (const z of [0.75, 0]) {
      const { points } = solve(stairAndWalk(), { x: 0, y: 0, z: 0 }, { x: 15, z });
      expect(points.length).toBeGreaterThan(0);
      expect(Math.max(...points.map((p) => p.y)), `goal at z = ${z}`).toBe(0);
    }
  });

  it('still takes the stair when the goal that names no height is below or beside him, not inside anything', () => {
    const down = solve(stairAndWalk(), { x: 14, y: 4, z: 0 }, { x: 0, z: 0 });
    expect(down.reached).toBe(true);
    expect(down.points[down.points.length - 1].y).toBeCloseTo(0);
  });

  it('reports an unreachable goal with the closest place that can be reached', () => {
    const world = walledYard();
    world.add(box(0, 0, 4, 1, 3, 5.4), false, 'door');
    const { points, reached } = solve(world, { x: -10, y: 0, z: -10 }, { x: 10, y: 0, z: -10 });
    expect(reached).toBe(false);
    const end = points[points.length - 1];
    expect(end.x).toBeCloseTo(-0.75);
    expect(Math.abs(end.z + 10)).toBeLessThan(0.3);
  });
});

describe('a map bigger than one search', () => {
  it('says so, goes as near as it can and plans again from there', () => {
    const world = new CollisionWorld();
    const grid = new NavGrid(world);
    const goal = { x: 200, y: 0, z: 0 };
    const search = new PathSearch(grid, { x: 0, y: 0, z: 0 }, goal, 300);
    let result: PathResult | null = null;
    while (!result) result = search.run(100);
    expect(result.reached).toBe(false);
    expect(result.partial).toBe(true);
    expect(result.points.at(-1)?.x).toBeGreaterThan(20);
  });

  it('calls a walled-in goal unreachable rather than searching for ever', () => {
    const world = new CollisionWorld();
    for (const [x0, z0, x1, z1] of [[8, -3, 9, 3], [15, -3, 16, 3], [8, -4, 16, -3], [8, 3, 16, 4]]) world.add(box(x0, 0, z0, x1, 3, z1));
    const search = new PathSearch(new NavGrid(world), { x: 6, y: 0, z: 0 }, { x: 12, y: 0, z: 0 }, 2000);
    let result: PathResult | null = null;
    while (!result) result = search.run(500);
    expect(result).toMatchObject({ reached: false, partial: false });
  });

  it('works far from the origin, wherever the bounds are', () => {
    const world = new CollisionWorld();
    world.add(box(4000, 0, -3010, 4001, 3, -2996));
    const { reached, points } = solve(world, { x: 3996, y: 0, z: -3000 }, { x: 4005, y: 0, z: -3000 });
    expect(reached).toBe(true);
    expect(walkable(world, { x: 3996, y: 0, z: -3000 }, points)).toBe(true);
  });
});

describe('PathFollower', () => {
  const run = (world: CollisionWorld, goal: Goal, seconds: number) => {
    const finder = new Pathfinder(world);
    const at = new Vector3(-10, 0, -10);
    const follower = new PathFollower(at);
    for (let t = 0; t < seconds; t += 1 / 60) {
      const next = follower.steer(finder, goal, 1 / 60);
      finder.tick();
      if (!next) continue;
      const step = new Vector3(next.x - at.x, 0, next.z - at.z);
      world.move(at, step.clampLength(0, 4 / 60), 0.3, 1.8);
    }
    return { at, follower };
  };

  it('walks a body round to a goal it cannot see', () => {
    const { at, follower } = run(walledYard(), { x: 10, y: 0, z: -10 }, 15);
    expect(Math.hypot(at.x - 10, at.z + 10)).toBeLessThan(0.4);
    expect(follower.unreachable).toBe(false);
  });

  it('replans when the door opens', () => {
    const world = walledYard();
    world.add(box(0, 0, 4, 1, 3, 5.4), false, 'door');
    const finder = new Pathfinder(world);
    const at = new Vector3(-10, 0, -10);
    const follower = new PathFollower(at);
    const goal = { x: 10, y: 0, z: -10 };
    for (let i = 0; i < 60; i++) {
      follower.steer(finder, goal, 1 / 60);
      finder.tick();
    }
    expect(follower.unreachable).toBe(true);
    world.remove('door');
    for (let i = 0; i < 60; i++) {
      follower.steer(finder, goal, 1 / 60);
      finder.tick();
    }
    expect(follower.unreachable).toBe(false);
  });
});

describe('steps and edges', () => {
  it('walks off a dais whose edge is exactly one step (in floats)', () => {
    const world = new CollisionWorld();
    world.add(box(-5, 0, -5, 5, 0.44, 5));
    world.add(box(-4, 0, -4, 4, 0.88, 4));
    world.add(box(-1, 0.88, -1, 1, 1.33, 1));
    expect(new NavGrid(world).walk({ x: 1.2, y: 1.33, z: 0 }, 3, 0)).toBeCloseTo(0.88);
  });

  it('never creeps a footprint up the side of a stair, and gets down again if something put it there', () => {
    const world = new CollisionWorld();
    world.add(box(-5, 0, -5, 5, 7.2, 0));
    for (let i = 1; i <= 4; i++) world.add(box(0.5 * i - 0.5, 0, 0, 0.5 * i, 7.2 + 0.4 * i, 2));
    const grid = new NavGrid(world);
    // Along the side of the flight, the footprint 5 cm into it: one step up is all a body may be lifted.
    expect(grid.walk({ x: -1, y: 7.2, z: -0.25 }, 2, -0.25)).toBeNull();
    const settled = grid.settle({ x: 0.75, y: 8, z: -0.25 });
    expect(settled.y).toBeCloseTo(7.2);
    expect(grid.walk(settled, -1, -1)).toBeCloseTo(7.2);
  });
});
