// Seen from afar a town keeps its shape and colour, and little else.
import { Box3, BufferGeometry, Color, Matrix4, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { Batcher, place } from '../batch';
import type { MaterialKey } from '../materials';
import { UNIT_BOX } from '../shapes';
import { weldFar, weldOwn, type FarPiece } from './farPlot';

/** Reads back what a batch would have drawn. */
class Open extends Batcher {
  pieces(): FarPiece[] {
    return [...this.parts].flatMap(([key, list]) => list.map((geometry) => ({ key, geometry })));
  }
}

function far(key: MaterialKey, shape: BufferGeometry, at: Matrix4, color = new Color(1, 1, 1)): BufferGeometry {
  const batch = new Open();
  batch.add(key, shape, at, { color });
  return weldFar(batch.pieces(), 0.45);
}

const triangles = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
const bounds = (g: BufferGeometry): Box3 => { g.computeBoundingBox(); return g.boundingBox!; };

describe('a plot seen from afar', () => {
  it('draws a dressed block as twelve triangles of the same size', () => {
    const block = far('sandstone', UNIT_BOX, place(10, 0, 5, 0, 8, 6, 5));
    expect(triangles(block)).toBe(12);
    const { min, max } = bounds(block);
    [[min.x, 6], [min.y, 0], [min.z, 2.5], [max.x, 14], [max.y, 6], [max.z, 7.5]].forEach(([got, want]) => expect(got).toBeCloseTo(want, 1));
  });

  it('keeps every face of the block turned outward', () => {
    const block = far('sandstone', UNIT_BOX, place(0, 0, 0, 0.4, 8, 6, 5));
    const [position, normal] = [block.getAttribute('position'), block.getAttribute('normal')];
    for (let i = 0; i < position.count; i++) {
      const outward = position.getX(i) * normal.getX(i) + (position.getY(i) - 3) * normal.getY(i) + position.getZ(i) * normal.getZ(i);
      expect(outward).toBeGreaterThan(0);
    }
  });

  it('thins a dome and leaves it standing', () => {
    const shape = new SphereGeometry(3, 40, 24);
    const dome = far('marble', shape, place(0, 0, 0));
    expect(triangles(dome)).toBeLessThan((shape.index!.count / 3) * 0.6);
    expect(bounds(dome).max.y).toBeGreaterThan(2.7);
  });

  it('makes a dark opening darker than the wall round it', () => {
    const shade = (key: MaterialKey): number => far(key, UNIT_BOX, place(0, 0, 0, 0, 3, 3, 3)).getAttribute('color').getX(0);
    expect(shade('dark')).toBeLessThan(shade('plaster') * 0.05);
  });
});

describe('a plot seen from across the street', () => {
  const plainer = (key: MaterialKey, shape: BufferGeometry, at: Matrix4): BufferGeometry | null => {
    const batch = new Open();
    batch.add(key, shape, at);
    return weldOwn(key, batch.pieces().map((p) => p.geometry), 0.05);
  };

  it.each([[0.3, 0.12, 4], [8, 6, 5], [1.2, 0.08, 0.09]])('loses the dressed edges of a block of %s by %s by %s m and nothing of its size', (w, h, d) => {
    const block = plainer('sandstone', UNIT_BOX, place(0, 0, 0, 0, w, h, d))!;
    expect(triangles(block)).toBe(12);
    const { min, max } = bounds(block);
    [[max.x - min.x, w], [max.y - min.y, h], [max.z - min.z, d]].forEach(([got, want]) => expect(got).toBeCloseTo(want, 4));
  });

  it('keeps a dome round to the light and a block flat', () => {
    const roundTriangles = (g: BufferGeometry): number => {
      const n = g.getAttribute('normal');
      return Array.from({ length: n.count / 3 }, (_, i) => i * 3).filter((i) => n.getX(i) !== n.getX(i + 1) || n.getY(i) !== n.getY(i + 1)).length;
    };
    expect(roundTriangles(plainer('sandstone', UNIT_BOX, place(0, 0, 0, 0, 3, 3, 3))!)).toBe(0);
    const dome = plainer('marble', new SphereGeometry(2, 24, 16), place(0, 0, 0))!;
    expect(roundTriangles(dome)).toBeGreaterThan(triangles(dome) * 0.9);
  });

  it('leaves materials with a picture of their own as they are', () => {
    expect(plainer('jali', UNIT_BOX, place(0, 0, 0))).toBeNull();
  });
});
