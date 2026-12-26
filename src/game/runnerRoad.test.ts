// The road against the built town: a floor under every step, nothing in the way, and no jump a free-runner cannot make.
import { describe, expect, it } from 'vitest';
import type { Leg } from '../ai/runner';
import { CollisionWorld } from '../core/collision';
import { addLayoutColliders } from '../world/colliders';
import { RUNNER_FROM, RUNNER_ROAD } from './runnerRoad';

const world = new CollisionWorld();
addLayoutColliders(world);

type Point = readonly [number, number, number];
const legs = RUNNER_ROAD.map((leg, i) => ({ leg, i, from: (i ? RUNNER_ROAD[i - 1].to : RUNNER_FROM) as Point }));
const flat = ([ax, , az]: Point, [bx, , bz]: Point): number => Math.hypot(bx - ax, bz - az);
/** Points every 0.2 m along the leg, with how far each is from its start. */
const along = (from: Point, to: Point) => {
  const steps = Math.ceil(flat(from, to) / 0.2);
  return Array.from({ length: steps + 1 }, (_, k) => {
    const [x, y, z] = from.map((v, axis) => v + (to[axis] - v) * (k / steps));
    return { x, y, z, far: flat(from, to) * (k / steps) };
  });
};
const floorAt = (x: number, y: number, z: number): number => world.groundAt(x, z, y + 0.45, 0.3);
/** Whatever a man with his feet at (x, floor, z) would be standing in. */
const inTheWay = (x: number, floor: number, z: number): string[] => world.colliders
  .filter(({ box: { min, max } }) => min.x < x + 0.25 && max.x > x - 0.25 && min.z < z + 0.25 && max.z > z - 0.25
    && max.y > floor + 0.45 && min.y < floor + 1.7)
  .map((c) => `${c.tag} at ${x.toFixed(1)},${z.toFixed(1)}`);
const run = ({ leg }: { leg: Leg }) => !leg.by;

describe('the runner’s road', () => {
  it('has a floor under every step he runs, and nothing in his way', () => {
    const faults = legs.filter(run).flatMap(({ leg, i, from }) => along(from, leg.to).flatMap(({ x, y, z }) => {
      const floor = floorAt(x, y, z);
      if (Math.abs(floor - y) > 0.45) return [`leg ${i}: floor ${floor} under ${y} at ${x.toFixed(1)},${z.toFixed(1)}`];
      return inTheWay(x, Math.max(y, floor), z).map((what) => `leg ${i}: ${what}`);
    }));
    expect(faults).toEqual([]);
  });

  it('asks no leap that Arman’s free-run cannot make, and lands each on a floor', () => {
    for (const { leg, from } of legs.filter(({ leg }) => leg.by === 'leap')) {
      const [x, y, z] = leg.to;
      expect(flat(from, leg.to)).toBeLessThan(4);
      expect(y - from[1]).toBeLessThanOrEqual(1);
      expect(floorAt(x, y, z)).toBeCloseTo(y, 1);
    }
  });

  it('vaults only walls that stand where it says, as high as it says', () => {
    for (const { leg, from } of legs.filter(({ leg }) => leg.by === 'vault')) {
      const { near, far, top } = leg.over!;
      const over = along(from, leg.to).filter(({ far: at }) => at > near && at < far);
      expect(Math.max(...over.map(({ x, z }) => world.groundAt(x, z, from[1] + 1.4, 0.05) - from[1]))).toBeCloseTo(top, 1);
    }
  });

  it('is long enough to be a chase, and ends at the gate', () => {
    const length = legs.reduce((sum, { from, leg }) => sum + flat(from, leg.to), 0);
    expect(length).toBeGreaterThan(150);
    expect(length).toBeLessThan(220);
    expect(RUNNER_ROAD.at(-1)!.to).toEqual([-76, 0, 0]);
  });
});
