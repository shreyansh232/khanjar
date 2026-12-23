import { describe, expect, it } from 'vitest';
import { closestOnRoute, headingTo, turnToward, wrapAngle } from './geometry';

describe('geometry', () => {
  it('heading 0 faces +Z and PI/2 faces +X', () => {
    expect(headingTo({ x: 0, z: 0 }, { x: 0, z: 5 })).toBeCloseTo(0);
    expect(headingTo({ x: 0, z: 0 }, { x: 5, z: 0 })).toBeCloseTo(Math.PI / 2);
  });

  it('wraps angles into (-PI, PI]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI / 2 - 2 * Math.PI)).toBeCloseTo(-Math.PI / 2);
  });

  it('turns the short way round, limited by step', () => {
    expect(turnToward(3, -3, 0.1)).toBeCloseTo(3.1);
    expect(turnToward(0, 0.05, 0.1)).toBe(0.05);
  });
});

describe('closestOnRoute', () => {
  it('projects onto the nearest leg and stays within its ends', () => {
    const route = [[0, 0], [10, 0], [10, 10]] as const;
    expect(closestOnRoute(route, { x: 4, z: -3 })).toEqual({ x: 4, z: 0 });
    expect(closestOnRoute(route, { x: 30, z: 6 })).toEqual({ x: 10, z: 6 });
    expect(closestOnRoute([[2, 2], [2, 2]], { x: 9, z: 9 })).toEqual({ x: 2, z: 2 });
  });
});
