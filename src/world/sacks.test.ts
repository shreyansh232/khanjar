import { Box3, type BufferGeometry, type Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Batcher } from './batch';
import { layCourse, LYING } from './sacks';

/** The room a shape takes up once `matrix` has placed it. */
function roomOf(shape: BufferGeometry, matrix?: Matrix4): Box3 {
  const placed = shape.clone();
  if (matrix) placed.applyMatrix4(matrix);
  placed.computeBoundingBox();
  return placed.boundingBox!;
}

describe('a lying sack', () => {
  it('is a metre each way and stands on the ground, so that its size is the size it is laid at', () => {
    const { min, max } = roomOf(LYING);
    [min.x, min.y, min.z].forEach((edge, i) => expect(edge).toBeCloseTo([-0.5, 0, -0.5][i], 2));
    [max.x, max.y, max.z].forEach((edge, i) => expect(edge).toBeCloseTo([0.5, 1, 0.5][i], 2));
  });
});

describe('a course of sacks', () => {
  it.each([[2.2, 1, 0], [2.2, 1, 1], [0.9, 1.6, 2], [2.1, 2.1, 3]])('over %s by %s m fills its block and keeps to it', (w, d, nth) => {
    const room = new Box3();
    const batch = { add: (_: string, shape: BufferGeometry, matrix: Matrix4) => room.union(roomOf(shape, matrix)) };
    layCourse(batch as unknown as Batcher, [0, 0, 0], [w, 0.4, d], nth, ['#000000']);
    for (const [low, high, side] of [[room.min.x, room.max.x, w], [room.min.z, room.max.z, d]]) {
      expect(low).toBeGreaterThan(-side / 2 - 0.05);
      expect(high).toBeLessThan(side / 2 + 0.05);
      expect(high - low).toBeGreaterThan(side - 0.1);
    }
    expect(room.min.y).toBeCloseTo(0, 2);
    expect(room.max.y).toBeCloseTo(0.42, 1);
  });
});
