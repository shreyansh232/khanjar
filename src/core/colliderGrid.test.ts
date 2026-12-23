import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ColliderGrid } from './colliderGrid';
import type { Collider } from './collision';

const box = (x0: number, z0: number, x1: number, z1: number): Collider =>
  ({ box: new Box3(new Vector3(x0, 0, z0), new Vector3(x1, 3, z1)), climbable: false });

describe('ColliderGrid', () => {
  it('lists a box that spans many cells once', () => {
    const grid = new ColliderGrid();
    const wall = box(-30, 0, 30, 1);
    grid.add(wall);
    expect(grid.around(0, 0, 10)).toEqual([wall]);
  });

  it('finds everything a line passes, whatever its direction, and leaves out what is far off', () => {
    const grid = new ColliderGrid();
    const boxes = [box(9, 9, 11, 11), box(-21, -11, -19, -9), box(9, -11, 11, -9)];
    boxes.forEach((b) => grid.add(b));
    expect(grid.along(0, 0, 20, 20)).toContain(boxes[0]);
    expect(grid.along(20, 20, 0, 0)).toContain(boxes[0]);
    expect(grid.along(0, 0, -40, -20)).toContain(boxes[1]);
    expect(grid.along(0, 0, 20, 20)).not.toContain(boxes[1]);
  });

  it('agrees with checking every box along random lines', () => {
    const grid = new ColliderGrid();
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const boxes = Array.from({ length: 120 }, () => {
      const [x, z] = [rnd() * 100 - 50, rnd() * 100 - 50];
      return box(x, z, x + rnd() * 9, z + rnd() * 9);
    });
    boxes.forEach((b) => grid.add(b));
    for (let n = 0; n < 200; n++) {
      const [ax, az, bx, bz] = [rnd() * 100 - 50, rnd() * 100 - 50, rnd() * 100 - 50, rnd() * 100 - 50];
      const found = new Set(grid.along(ax, az, bx, bz));
      for (let t = 0; t <= 1; t += 0.01) {
        const p = new Vector3(ax + (bx - ax) * t, 1, az + (bz - az) * t);
        for (const b of boxes) if (b.box.containsPoint(p)) expect(found.has(b)).toBe(true);
      }
    }
  });

  it('forgets a removed box', () => {
    const grid = new ColliderGrid();
    const door = box(0, 0, 1, 1);
    grid.add(door);
    grid.remove(door);
    expect(grid.around(0, 0, 2)).toHaveLength(0);
  });
});
