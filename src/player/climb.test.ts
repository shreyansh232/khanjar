import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Collider } from '../core/collision';
import { isRoof, pushesInto, surfaceUnder, wallNormal } from './climb';

// Building b11 from the layout: x ∈ [-14, -4], z ∈ [-26, -14], 7 m tall.
const b11 = new Box3(new Vector3(-14, 0, -26), new Vector3(-4, 7, -14));

describe('wallNormal', () => {
  it('finds the east face when standing just east of the building', () => {
    expect(wallNormal(b11, new Vector3(-3.7, 0, -20))).toEqual({ x: 1, z: 0 });
  });

  it('finds the north face (min z)', () => {
    expect(wallNormal(b11, new Vector3(-9, 2, -26.3))).toEqual({ x: 0, z: -1 });
  });

  it('is the wall he stands in front of at a corner, not the one he is level with', () => {
    for (const z of [-26, -26.2, -14]) expect(wallNormal(b11, new Vector3(-3.3, 2, z))).toEqual({ x: 1, z: 0 });
  });

  it('is the nearest one when he is pressed a little into it', () => {
    expect(wallNormal(b11, new Vector3(-4.05, 0, -20))).toEqual({ x: 1, z: 0 });
  });
});

describe('pushesInto', () => {
  it('accepts heading into the wall and rejects sliding along it', () => {
    const east = { x: 1, z: 0 };
    expect(pushesInto({ x: -1, z: 0 }, east)).toBe(true);
    expect(pushesInto({ x: -0.3, z: 0.95 }, east)).toBe(false);
    expect(pushesInto({ x: 1, z: 0 }, east)).toBe(false);
  });
});

describe('surfaceUnder', () => {
  const ground: Collider[] = [
    { box: b11, climbable: true, tag: 'b11' },
    { box: new Box3(new Vector3(-4, 6.85, -20.6), new Vector3(4, 7, -19.4)), climbable: false, tag: 'plank' },
    { box: new Box3(new Vector3(2, 0, 2), new Vector3(3, 0.9, 3)), climbable: false, tag: 'stall' },
  ];

  it('reports the roof under the feet', () => {
    const c = surfaceUnder(ground, new Vector3(-8, 7, -20), 0.3);
    expect(c?.tag).toBe('b11');
    expect(isRoof(c)).toBe(true);
  });

  it('treats planks as roofs and stalls as not', () => {
    expect(isRoof(surfaceUnder(ground, new Vector3(0, 7, -20), 0.3))).toBe(true);
    expect(isRoof(surfaceUnder(ground, new Vector3(2.5, 0.9, 2.5), 0.3))).toBe(false);
  });

  it('is null on open ground', () => {
    expect(surfaceUnder(ground, new Vector3(0, 0, 0), 0.3)).toBeNull();
  });
});
