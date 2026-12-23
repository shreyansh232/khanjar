import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { dressedBox } from './box';

describe('dressedBox', () => {
  const g = dressedBox(2, 1, 0.5);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');

  it('keeps the size it was asked for and stands on the ground', () => {
    g.computeBoundingBox();
    expect(g.boundingBox?.min.toArray()).toEqual([-1, 0, -0.25]);
    expect(g.boundingBox?.max.toArray()).toEqual([1, 1, 0.25]);
  });

  it('winds every triangle outward', () => {
    const index = g.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, index.getX(i + k)));
      const facing = b.clone().sub(a).cross(c.clone().sub(a));
      const outward = new Vector3();
      for (let k = 0; k < 3; k++) outward.add(new Vector3().fromBufferAttribute(nor, index.getX(i + k)));
      expect(facing.dot(outward)).toBeGreaterThan(0);
    }
  });
});
