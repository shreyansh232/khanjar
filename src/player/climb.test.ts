import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Collider } from '../core/collision';
import { CLIMB, isRoof, mantleTarget, pushesInto, readyToMantle, snapToFace, surfaceUnder, wallNormal } from './climb';

// Building b11 from the layout: x ∈ [-14, -4], z ∈ [-26, -14], 7 m tall.
const b11 = new Box3(new Vector3(-14, 0, -26), new Vector3(-4, 7, -14));

describe('wallNormal', () => {
  it('finds the east face when standing just east of the building', () => {
    expect(wallNormal(b11, new Vector3(-3.7, 0, -20))).toEqual({ x: 1, z: 0 });
  });

  it('finds the north face (min z)', () => {
    expect(wallNormal(b11, new Vector3(-9, 2, -26.3))).toEqual({ x: 0, z: -1 });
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

describe('snapToFace', () => {
  it('holds the body one radius off the face and inside its span', () => {
    const pos = new Vector3(-3.5, 3, -13);
    snapToFace(b11, { x: 1, z: 0 }, pos, 0.3);
    expect(pos.x).toBeCloseTo(-3.699, 3);
    expect(pos.z).toBeCloseTo(-14.3);
  });
});

describe('mantle', () => {
  it('starts when the hands can reach the roof edge', () => {
    expect(readyToMantle(7 - CLIMB.reach - 0.1, 7)).toBe(false);
    expect(readyToMantle(7 - CLIMB.reach, 7)).toBe(true);
  });

  it('ends on the roof, inset from the edge', () => {
    const to = mantleTarget(b11, { x: 1, z: 0 }, new Vector3(-3.7, 5.5, -20), 0.7);
    expect(to).toEqual({ x: -4.4, y: 7, z: -20 });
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
