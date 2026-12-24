import { describe, expect, it } from 'vitest';
import { wallRun } from './fortBuild';

describe('a run of wall and the doors in it', () => {
  // A painted band 0.9 m high along a wall whose one door is on the floor above, and the frieze over a door below.
  it.each([['wholly over it', 0, 0.9, 4], ['wholly under it', 4, 4.35, 0], ['across its top', 0, 1.2, 0.6]])('keeps to its own heights with a door %s', (_, y0, y1, sill) => {
    const boxes = wallRun('x', 0, 10, 0, 1, y0, y1, [{ at: 5, y0: sill }]);
    for (const [, bottom, , , top] of boxes) {
      expect(bottom).toBeGreaterThanOrEqual(y0);
      expect(top).toBeLessThanOrEqual(y1);
      expect(top).toBeGreaterThan(bottom);
    }
    expect(boxes.filter(([from, , , to]) => from < 5 && to > 5).length).toBeGreaterThan(0);
  });
});
