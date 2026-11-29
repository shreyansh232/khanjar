import { describe, expect, it } from 'vitest';
import { CLIMB_ROUTES, FIRST_HOLD, HOLD_SPACING, holdHeights, routeNear } from './climbRoutes';

describe('CLIMB_ROUTES', () => {
  it('puts routes at both corners of a street-facing wall', () => {
    const east = CLIMB_ROUTES.filter((r) => r.buildingId === 'b11' && r.normal.x === 1);
    expect(east.map((r) => r.z).sort((a, b) => a - b)).toEqual([-25.1, -14.9]);
    expect(east.every((r) => r.x === -4 && r.top === 7)).toBe(true);
  });

  it('never puts routes on the outer edge of the block', () => {
    expect(CLIMB_ROUTES.some((r) => Math.abs(r.x) >= 28 && r.normal.x !== 0)).toBe(false);
    expect(CLIMB_ROUTES.some((r) => Math.abs(r.z) >= 40 && r.normal.z !== 0)).toBe(false);
  });

  it('lets the safehouse be climbed', () => {
    expect(CLIMB_ROUTES.some((r) => r.buildingId === 'b35')).toBe(true);
  });
});

describe('holdHeights', () => {
  it('spaces holds evenly below the roof edge', () => {
    const route = CLIMB_ROUTES.find((r) => r.top === 7)!;
    const holds = holdHeights(route);
    expect(holds[0]).toBe(FIRST_HOLD);
    expect(holds[1] - holds[0]).toBeCloseTo(HOLD_SPACING);
    expect(holds.at(-1)!).toBeLessThan(7 - 0.3);
  });
});

describe('routeNear', () => {
  it('finds a route within reach along the wall, and none between routes', () => {
    expect(routeNear('b11', { x: 1, z: 0 }, { x: -3.7, z: -15.3 }, 0.8)?.z).toBe(-14.9);
    expect(routeNear('b11', { x: 1, z: 0 }, { x: -3.7, z: -20 }, 0.8)).toBeNull();
    expect(routeNear('b11', { x: -1, z: 0 }, { x: -3.7, z: -15 }, 0.8)).toBeNull();
  });
});
