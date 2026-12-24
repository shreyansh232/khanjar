// Seen from afar a town keeps its shape and colour, and little else.
import { Box3, BufferGeometry, Color, Matrix4, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { Batcher, place } from '../batch';
import type { MaterialKey } from '../materials';
import { UNIT_BOX } from '../shapes';
import { drawFar, drawOwn, plainer, type FarPiece } from './farPlot';

/** Reads back what a batch would have drawn. */
class Open extends Batcher {
  pieces(): FarPiece[] {
    return [...this.parts].flatMap(([key, list]) => list.map((geometry) => ({ key, geometry })));
  }
}

function far(key: MaterialKey, shape: BufferGeometry, at: Matrix4, color = new Color(1, 1, 1)): BufferGeometry {
  const batch = new Open();
  batch.add(key, shape, at, { color });
  return drawFar(batch.pieces().map((p) => plainer(p, 0.05)), 0.45);
}

const triangles = (g: BufferGeometry): number => g.index!.count / 3;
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

describe('a thin piece', () => {
  it('keeps the height of its upper side at every distance', () => {
    const cover = far('cloth', UNIT_BOX, place(0, 0.36, 0, 0, 0.8, 0.03, 1.8));
    expect(bounds(cover).max.y).toBeCloseTo(0.39, 4);
    expect(bounds(cover).min.y).toBeCloseTo(0.36, 4);
  });
});

describe('a plot seen from across the street', () => {
  const plain = (key: MaterialKey, shape: BufferGeometry, at: Matrix4): BufferGeometry => {
    const batch = new Open();
    batch.add(key, shape, at);
    return drawOwn(key, batch.pieces().map((p) => plainer(p, 0.05)));
  };

  it.each([[0.3, 0.12, 4], [8, 6, 5], [1.2, 0.08, 0.09]])('loses the dressed edges of a block of %s by %s by %s m and nothing of its size', (w, h, d) => {
    const block = plain('sandstone', UNIT_BOX, place(0, 0, 0, 0, w, h, d));
    expect(triangles(block)).toBe(12);
    const { min, max } = bounds(block);
    [[max.x - min.x, w], [max.y - min.y, h], [max.z - min.z, d]].forEach(([got, want]) => expect(got).toBeCloseTo(want, 4));
  });

  it('keeps a dome round to the light and a block flat', () => {
    const roundTriangles = (g: BufferGeometry): number => {
      const [n, at] = [g.getAttribute('normal'), g.index!.array];
      return Array.from({ length: at.length / 3 }, (_, i) => i * 3).filter((i) => n.getX(at[i]) !== n.getX(at[i + 1]) || n.getY(at[i]) !== n.getY(at[i + 1])).length;
    };
    expect(roundTriangles(plain('sandstone', UNIT_BOX, place(0, 0, 0, 0, 3, 3, 3)))).toBe(0);
    const dome = plain('marble', new SphereGeometry(2, 24, 16), place(0, 0, 0));
    expect(roundTriangles(dome)).toBeGreaterThan(triangles(dome) * 0.9);
  });

  it('lays the texture as the full shape has it', () => {
    const batch = new Open();
    batch.add('wood', UNIT_BOX, place(3, 1, -2, 0, 4, 0.1, 0.2));
    const [{ geometry: full }] = batch.pieces();
    const reach = (g: BufferGeometry): number[] => {
      const uv = g.getAttribute('uv');
      const all = Array.from({ length: uv.count }, (_, i) => [uv.getX(i), uv.getY(i)]);
      return [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
    };
    const got = reach(plain('wood', UNIT_BOX, place(3, 1, -2, 0, 4, 0.1, 0.2)));
    reach(full).forEach((want, i) => expect(Math.abs(got[i] - want)).toBeLessThan(0.1));
  });
});
