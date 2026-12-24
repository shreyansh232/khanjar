import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Carry } from './carry';

describe('Carry', () => {
  it('goes on from where he was at the speed he had, and fades to nothing', () => {
    const carry = new Carry();
    carry.start(new Vector3(0.3, 0, 0), new Vector3(0, 6, 0));
    const dt = 1 / 240;
    carry.update(dt);
    expect(carry.offset.x).toBeCloseTo(0.3, 2);
    expect(carry.offset.y / dt).toBeCloseTo(6, 0);
    for (let t = 0; t < 0.6; t += dt) carry.update(dt);
    expect(carry.offset.length()).toBeLessThan(0.01);
  });
});
