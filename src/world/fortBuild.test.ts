import { describe, expect, it } from 'vitest';
import { DOOR, wallRun } from './fortBuild';

/** The floor of the upper door. */
const UPSTAIRS = 3.9;

/** A run 10 m long with a door on the ground at 3 m and one upstairs at 7 m. */
const run = (y0: number, y1: number) => wallRun('x', 0, 10, 0, 0.1, y0, y1, [{ at: 3 }, { at: 7, y0: UPSTAIRS }]);
/** Whether anything is drawn over the point, a box built inside out included. */
const covers = (boxes: ReturnType<typeof run>, u: number, y: number): boolean =>
  boxes.some(([x0, lo, , x1, hi]) => u > x0 && u < x1 && y > Math.min(lo, hi) && y < Math.max(lo, hi));

describe('a run of wall and the doors in it', () => {
  it('leaves the doors of a whole wall open and closes the rest', () => {
    const wall = run(0, 8);
    expect(covers(wall, 3, 1.6)).toBe(false);
    expect(covers(wall, 3, DOOR.h + 0.1)).toBe(true);
    expect(covers(wall, 7, 1.6)).toBe(true);
    expect(covers(wall, 7, 5)).toBe(false);
    expect(covers(wall, 5, 5)).toBe(true);
  });

  // The painted bands of a room are runs too.
  it.each([['a dado', 0, 0.9], ['a stripe', 1.2, 1.27], ['a frieze over the door', 3.4, 3.75], ['a band across the upper sill', 3.5, 4.2], ['a dado upstairs', UPSTAIRS, 4.8]])(
    'paints %s no higher and no lower than it is, and not across a door', (_, y0, y1) => {
      const band = run(y0, y1);
      for (const [, lo, , , hi] of band) {
        expect(lo).toBeGreaterThanOrEqual(y0);
        expect(hi).toBeLessThanOrEqual(y1);
        expect(hi).toBeGreaterThan(lo);
      }
      for (const y of [y0 + 0.01, y1 - 0.01]) {
        expect(covers(band, 3, y)).toBe(y > DOOR.h);
        expect(covers(band, 7, y)).toBe(y < UPSTAIRS);
        expect(covers(band, 5, y)).toBe(true);
      }
    });
});
