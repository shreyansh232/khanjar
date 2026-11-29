import { describe, expect, it } from 'vitest';
import { RouteCursor, stepToward } from './path';

const LINE = [[0, 0], [0, 10], [10, 10]] as const;

describe('RouteCursor', () => {
  it('loops back to the first point', () => {
    const route = new RouteCursor(LINE, 'loop');
    const seen = [route.index];
    for (let i = 0; i < 4; i++) { route.next(); seen.push(route.index); }
    expect(seen).toEqual([0, 1, 2, 0, 1]);
  });

  it('bounces at both ends in ping-pong mode', () => {
    const route = new RouteCursor(LINE, 'pingpong');
    const seen = [route.index];
    for (let i = 0; i < 5; i++) { route.next(); seen.push(route.index); }
    expect(seen).toEqual([0, 1, 2, 1, 0, 1]);
  });

  it('can start mid-route walking backwards', () => {
    const route = new RouteCursor(LINE, 'pingpong', 1, -1);
    route.next();
    expect(route.index).toBe(0);
    route.next();
    expect(route.index).toBe(1);
  });

  it('finds the nearest waypoint and resets', () => {
    const route = new RouteCursor(LINE, 'loop');
    expect(route.nearestIndex({ x: 9, z: 11 })).toBe(2);
    route.rejoinAt(2);
    route.reset();
    expect(route.index).toBe(0);
  });

  it('rejects degenerate routes', () => {
    expect(() => new RouteCursor([[0, 0]], 'loop')).toThrow();
  });
});

describe('stepToward', () => {
  it('moves part of the way', () => {
    const r = stepToward({ x: 0, z: 0 }, { x: 0, z: 10 }, 4);
    expect(r).toEqual({ x: 0, z: 4, arrived: false });
  });

  it('lands exactly on the goal when close enough', () => {
    expect(stepToward({ x: 0, z: 0 }, { x: 3, z: 4 }, 6)).toEqual({ x: 3, z: 4, arrived: true });
  });
});
