import { describe, expect, it } from 'vitest';
import { crowding, quietest, type Man, type WayOut } from './wheeling';

const gate: WayOut = { id: 'gate', at: { x: -76, y: 0, z: 0 } };
const drain: WayOut = { id: 'drain', at: { x: -103, y: 0, z: -29 } };
const man = (x: number, z: number, change: Partial<Man> = {}): Man => ({ alive: true, aware: false, position: { x, z }, ...change });

describe('the pigeon over the quietest way out', () => {
  it('counts men by how near they are, hunters double, and the dead not at all', () => {
    expect(crowding(gate, [man(-76, 0)])).toBeCloseTo(1);
    expect(crowding(gate, [man(-76, 9)])).toBeCloseTo(0.5);
    expect(crowding(gate, [man(-76, 0, { aware: true })])).toBeCloseTo(2);
    expect(crowding(gate, [man(-76, 0, { alive: false }), man(-140, 0)])).toBe(0);
  });
  it('keeps to where the fewest men are', () => {
    expect(quietest([gate, drain], [man(-74, 2), man(-74, -2)], null)).toBe('drain');
    expect(quietest([gate, drain], [man(-103, -27)], null)).toBe('gate');
  });
  it('does not flit between two that are much alike', () => {
    const men = [man(-103, -20), man(-76, 11)];
    expect(quietest([gate, drain], men, 'gate')).toBe('gate');
    expect(quietest([gate, drain], men, 'drain')).toBe('drain');
    expect(quietest([gate, drain], [...men, man(-76, 1), man(-75, 0)], 'gate')).toBe('drain');
  });
});
