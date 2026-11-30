import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { boundsOf, footprintsOf, mapAngle, pinToRim, toMap } from './minimapMath';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 =>
  new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));

describe('footprintsOf', () => {
  it('keeps buildings and walls and drops low props, planks and the world bounds', () => {
    const list = footprintsOf([
      { box: box(0, 0, 0, 4, 8, 6), tag: 'house' },
      { box: box(0, 0, 0, 1, 0.5, 1), tag: 'rug' },
      { box: box(0, 4, 0, 5, 4.15, 1), tag: 'plank' },
      { box: box(-9, 0, -9, -8, 30, 9), tag: 'bounds' },
    ]);
    expect(list).toEqual([{ x0: 0, z0: 0, x1: 4, z1: 6, height: 8 }]);
  });
});

describe('boundsOf', () => {
  it('wraps every footprint with a margin, and copes with none', () => {
    const b = boundsOf([{ x0: -10, z0: 2, x1: 4, z1: 8, height: 5 }, { x0: 0, z0: -3, x1: 20, z1: 1, height: 5 }], 5);
    expect(b).toEqual({ minX: -15, maxX: 25, minZ: -8, maxZ: 13 });
    expect(boundsOf([], 5).minX).toBe(-5);
  });
});

describe('toMap', () => {
  it('puts what the camera faces straight up', () => {
    expect(toMap(0, 10, 0, 2).y).toBeCloseTo(-20);
    expect(toMap(0, 10, 0, 2).x).toBeCloseTo(0);
    const east = Math.PI / 2;
    const ahead = toMap(10, 0, east, 1);
    expect(ahead.x).toBeCloseTo(0);
    expect(ahead.y).toBeCloseTo(-10);
  });

  it('puts the camera\'s right on the right', () => {
    // Facing +Z the right-hand side is world -X.
    expect(toMap(-5, 0, 0, 1).x).toBeCloseTo(5);
    expect(toMap(5, 0, 0, 1).x).toBeCloseTo(-5);
  });

  it('turns north around as the camera turns', () => {
    const north = toMap(0, 1, Math.PI, 1);
    expect(north.y).toBeCloseTo(1);
  });
});

describe('pinToRim', () => {
  it('leaves inside points and pins outside ones to the circle', () => {
    expect(pinToRim(3, 4, 10)).toEqual({ x: 3, y: 4, outside: false });
    const p = pinToRim(30, 40, 10);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(10);
    expect(p.outside).toBe(true);
  });
});

describe('mapAngle', () => {
  it('is zero when facing the camera direction and a quarter turn for the camera\'s right', () => {
    expect(mapAngle(1.2, 1.2)).toBe(0);
    expect(mapAngle(0, -Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  });
});
