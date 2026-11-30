import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../world/layout';
import { newWalker, walkAlong } from './porters';

const ROUTE: readonly Vec2[] = [[0, 0], [10, 0], [10, 10]];

describe('walkAlong', () => {
  it('walks the route end to end, waits, and comes back', () => {
    const w = newWalker(ROUTE);
    let t = 0;
    while (w.index < 2 && t < 60) { walkAlong(w, ROUTE, 2, 3, 0.1); t += 0.1; }
    expect(w.at.x).toBeCloseTo(10);
    expect(w.at.z).toBeCloseTo(10);
    expect(w.waiting).toBeGreaterThan(0);
    expect(w.direction).toBe(-1);
    expect(walkAlong(w, ROUTE, 2, 3, 0.5)).toBe(false);
    for (let i = 0; i < 100; i++) walkAlong(w, ROUTE, 2, 3, 0.2);
    expect(w.at.z).toBeLessThan(10);
  });

  it('heads along the leg it is on', () => {
    const w = newWalker(ROUTE);
    walkAlong(w, ROUTE, 2, 3, 0.1);
    expect(w.heading).toBeCloseTo(Math.PI / 2);
  });
});
