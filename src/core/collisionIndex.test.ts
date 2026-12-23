// The spatial index must never change an answer: every query is compared with a plain walk over all the boxes.
import { Box3, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type Collider, CollisionWorld, STEP_HEIGHT } from './collision';

const RADIUS = 0.3;
const HEIGHT = 1.75;

function randomSource(seed: number): (lo: number, hi: number) => number {
  let s = seed;
  return (lo, hi) => lo + ((s = (s * 16807) % 2147483647) / 2147483647) * (hi - lo);
}

/** `count` boxes over a `size` m square: mostly props and houses, some long walls, some floating planks. */
function randomWorld(count: number, size: number, seed: number): CollisionWorld {
  const world = new CollisionWorld();
  const r = randomSource(seed);
  for (let i = 0; i < count; i++) {
    const long = r(0, 1) < 0.05;
    const [x, z] = [r(-size / 2, size / 2), r(-size / 2, size / 2)];
    const base = r(0, 1) < 0.2 ? r(0.5, 6) : 0;
    const max = new Vector3(x + r(0.2, long ? 60 : 8), base + r(0.1, 7), z + r(0.2, long ? 2 : 8));
    world.add(new Box3(new Vector3(x, base, z), max), r(0, 1) < 0.5, `t${i % 50}`);
  }
  return world;
}

function bruteGround(colliders: readonly Collider[], x: number, z: number, y: number, radius: number): number {
  let best = 0;
  for (const { box } of colliders) {
    const over = x + radius > box.min.x && x - radius < box.max.x && z + radius > box.min.z && z - radius < box.max.z;
    if (over && box.max.y <= y + STEP_HEIGHT) best = Math.max(best, box.max.y);
  }
  return best;
}

function bruteSight(colliders: readonly Collider[], a: Vector3, b: Vector3): boolean {
  const ray = new Ray(a, b.clone().sub(a).normalize());
  return colliders.every(({ box }) => {
    if (box.containsPoint(a) || box.containsPoint(b)) return true;
    const hit = ray.intersectBox(box, new Vector3());
    return !hit || hit.distanceTo(a) >= a.distanceTo(b);
  });
}

function expectSameAnswers(world: CollisionWorld, size: number, queries: number, seed: number): void {
  const r = randomSource(seed);
  const point = (): Vector3 => new Vector3(r(-size / 2, size / 2), r(0, 9), r(-size / 2, size / 2));
  for (let n = 0; n < queries; n++) {
    const a = point();
    expect(world.groundAt(a.x, a.z, a.y, RADIUS)).toBe(bruteGround(world.colliders, a.x, a.z, a.y, RADIUS));
    const b = r(0, 1) < 0.5 ? point() : a.clone().add(new Vector3(r(-12, 12), r(-2, 2), r(-12, 12)));
    expect(world.lineOfSight(a, b)).toBe(bruteSight(world.colliders, a, b));
  }
}

/** A world that files everything in one list: what `move` did before the index. */
function unindexed(world: CollisionWorld): CollisionWorld {
  const plain = new CollisionWorld();
  const entries = world.colliders.map((collider, i) => ({ collider, order: i + 1 }));
  const everything = {
    around: () => world.colliders, along: () => world.colliders,
    orderedAround: (_x: number, _z: number, _r: number, after: number) => entries.slice(after),
  };
  Object.assign(plain, { colliders: world.colliders, grid: everything });
  return plain;
}

describe('the spatial index', () => {
  it('gives the same ground and sight lines as walking every box', () => {
    expectSameAnswers(randomWorld(600, 160, 11), 160, 3000, 3);
  });

  it('moves bodies exactly as walking every box does', () => {
    const world = randomWorld(600, 160, 21);
    const plain = unindexed(world);
    const r = randomSource(5);
    for (let n = 0; n < 3000; n++) {
      const start = new Vector3(r(-80, 80), r(0, 8), r(-80, 80));
      const delta = new Vector3(r(-0.4, 0.4), r(-0.6, 0.3), r(-0.4, 0.4));
      const [p, q] = [start.clone(), start.clone()];
      const got = world.move(p, delta, RADIUS, HEIGHT);
      const want = plain.move(q, delta, RADIUS, HEIGHT);
      expect(p.distanceTo(q)).toBeLessThan(1e-9);
      expect([got.grounded, got.hitCeiling]).toEqual([want.grounded, want.hitCeiling]);
    }
  });

  it('stays right while doors are taken out and put back', () => {
    const world = randomWorld(400, 120, 31);
    const doors = ['t3', 't9', 't27'].map((tag) => world.remove(tag));
    expect(doors.every((d) => d.length > 0)).toBe(true);
    expectSameAnswers(world, 120, 800, 7);
    world.restore(doors[1]);
    world.restore(doors[1]);
    expectSameAnswers(world, 120, 800, 8);
  });

  it('is far quicker than a full walk in a world of 10,000 boxes', () => {
    const world = randomWorld(10_000, 1000, 41);
    const r = randomSource(9);
    const bodies = Array.from({ length: 60 }, () => new Vector3(r(-500, 500), 0, r(-500, 500)));
    const step = new Vector3(0.05, -0.02, 0.05);
    // One frame: sixty people move and look at something up to 45 m off.
    const frame = (w: CollisionWorld): void => {
      for (const p of bodies) {
        w.move(p, step, RADIUS, HEIGHT);
        w.lineOfSight(p, new Vector3(p.x + r(-32, 32), 1, p.z + r(-32, 32)));
      }
    };
    const time = (w: CollisionWorld, frames: number): number => {
      const started = performance.now();
      for (let f = 0; f < frames; f++) frame(w);
      return (performance.now() - started) / frames;
    };
    // Compared with each other in one run, so a busy machine slows both alike.
    const plain = unindexed(world);
    time(world, 5);
    time(plain, 1);
    const [indexed, walked] = [time(world, 40), time(plain, 3)];
    expect(walked / indexed, `indexed ${indexed.toFixed(3)} ms, full walk ${walked.toFixed(2)} ms a frame`).toBeGreaterThan(20);
  });
});

describe('near', () => {
  it('lists every box in reach, in the order a walk over all of them would meet it', () => {
    const world = randomWorld(600, 80, 11);
    world.restore(world.remove('t7'));
    const r = randomSource(23);
    for (let n = 0; n < 400; n++) {
      const [x, z, radius] = [r(-40, 40), r(-40, 40), r(0.3, 5)];
      const near = world.near(x, z, radius);
      expect(near).toEqual(world.colliders.filter((c) => near.includes(c)));
      const touching = world.colliders.filter(({ box }) =>
        x + radius > box.min.x && x - radius < box.max.x && z + radius > box.min.z && z - radius < box.max.z);
      expect(touching.every((c) => near.includes(c))).toBe(true);
    }
  });
});
