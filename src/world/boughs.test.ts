import { PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { markBoughs } from './boughs';

/** A limb 4 m long from (x, 0) upward, stored row by row from root to tip. */
const limb = (x: number) => new PlaneGeometry(0.2, 4, 1, 8).rotateX(Math.PI).translate(x, 2, 0);

describe('markBoughs', () => {
  it('keeps the trunk whole, lets each bough fade towards its tip, and leaves the thin wood to thin out', () => {
    const boughs = mergeGeometries([limb(0), limb(5), limb(10)]);
    const wood = mergeGeometries([limb(0), limb(5), limb(10), limb(15)]);
    markBoughs(wood, boughs);
    const place = wood.getAttribute('position');
    const markAt = (x: number, y: number): number => {
      for (let i = 0; i < place.count; i++) {
        if (Math.abs(place.getX(i) - x) < 0.5 && Math.abs(place.getY(i) - y) < 0.01) return wood.getAttribute('bough').getX(i);
      }
      throw new Error('no such row');
    };
    expect([markAt(0, 0), markAt(0, 4)]).toEqual([1, 1]);
    for (const x of [5, 10]) {
      expect(markAt(x, 0)).toBe(1);
      expect(markAt(x, 3)).toBeLessThan(0.8);
      expect(markAt(x, 4)).toBeLessThan(0.05);
    }
    expect(markAt(15, 0)).toBe(0);
  });
});
