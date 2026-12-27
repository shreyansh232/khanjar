import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { beside, facesHim, HOLD, isBehind, mirrored, wayOf } from './holdPose';

const man = new Vector3(3, 0, -2);

describe('the hold', () => {
  it('counts ahead and left from the way he faces', () => {
    const north = beside(man, 0, [1, 2, 3]);
    expect([north.x, north.y, north.z]).toEqual([5, 3, -1]);
    const east = beside(man, Math.PI / 2, [1, 2, 0]);
    expect(east.x).toBeCloseTo(4);
    expect(east.z).toBeCloseTo(-4);
    expect(beside(man, 0, mirrored([0, 2, 0])).x).toBeCloseTo(1);
  });

  it('stands Arman close behind him whichever way he faces', () => {
    for (const facing of [0, 1, 2.5, -2]) {
      const arman = beside(man, facing, HOLD.stands);
      expect(isBehind(man, facing, arman)).toBe(true);
      expect(arman.distanceTo(man)).toBeLessThan(0.35);
    }
  });

  it('lays the blade across him from his right to his left', () => {
    const way = wayOf(0, HOLD.blade);
    expect(way.length()).toBeCloseTo(1);
    expect(way.x).toBeGreaterThan(0.9);
    expect(HOLD.fist[1]).toBeLessThan(0);
  });

  it('knows behind from beside and before', () => {
    expect(isBehind(man, 0, { x: 3, y: 0, z: -3 })).toBe(true);
    expect(isBehind(man, 0, { x: 4, y: 0, z: -2 })).toBe(false);
    expect(isBehind(man, 0, { x: 3, y: 0, z: -1 })).toBe(false);
  });

  it('knows before his eyes from beside him', () => {
    expect(facesHim(man, 0, { x: 3, y: 0, z: 0 })).toBe(true);
    expect(facesHim(man, 0, { x: 4.5, y: 0, z: -1.5 })).toBe(false);
    expect(facesHim(man, 0, { x: 3, y: 0, z: -4 })).toBe(false);
  });
});
