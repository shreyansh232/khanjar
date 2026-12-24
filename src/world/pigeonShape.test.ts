import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { foldedWing, head, innerWing, legs, neck, outerWing, roostingPigeon, STANDS, tail, trunk } from './pigeonShape';

const triangles = (parts: readonly BufferGeometry[]): number => parts.reduce((sum, part) => sum + part.getIndex()!.count / 3, 0);
/** Where the faces of a shape look on the whole. */
function outlook(shape: BufferGeometry): number {
  const normal = shape.getAttribute('normal');
  return Array.from({ length: normal.count }, (_, i) => normal.getX(i)).reduce((sum, x) => sum + x, 0) / normal.count;
}

describe('the pigeon', () => {
  it('costs no more than 1,500 triangles, flying or standing', () => {
    const always = [trunk(), neck(), head(), tail()];
    expect(triangles([...always, innerWing(), innerWing(), outerWing(), outerWing()])).toBeLessThanOrEqual(1500);
    expect(triangles([...always, legs(), foldedWing(), foldedWing()])).toBeLessThanOrEqual(1500);
  });

  it('is as long and as wide as a pigeon', () => {
    const size = (shape: BufferGeometry) => { shape.computeBoundingBox(); return shape.boundingBox!; };
    expect(size(trunk()).max.x * 2).toBeCloseTo(0.114, 2);
    expect(size(tail()).min.z).toBeGreaterThan(-0.24);
    expect(size(legs()).min.y).toBeCloseTo(-STANDS, 5);
  });

  it('roosts on its feet for a tenth of that, both wings looking outward', () => {
    const parts = roostingPigeon().map(([shape]) => shape);
    expect(triangles(parts)).toBeLessThan(150);
    const [left, right] = parts.slice(-2);
    expect(outlook(left)).toBeGreaterThan(0.3);
    expect(outlook(right)).toBeLessThan(-0.3);
    for (const part of parts) {
      part.computeBoundingBox();
      expect(part.boundingBox!.min.y).toBeGreaterThan(-0.02);
    }
  });
});
