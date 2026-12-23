import { BoxGeometry, Color, ConeGeometry, Matrix4, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { plantStand } from './plantStands';

const at = (geometry: BoxGeometry | ConeGeometry, x: number, color: number) => ({ geometry, matrix: new Matrix4().makeTranslation(x, 0, 0), color: new Color(color) });

describe('a stand of trees seen from afar', () => {
  const [box, cone] = [new BoxGeometry(), new ConeGeometry()];
  const stand = plantStand([at(box, 0, 0xff0000), at(cone, 10, 0x00ff00), at(box, 20, 0x0000ff)], new MeshStandardMaterial());

  it('puts every tree in its own place with its own tint', () => {
    const matrix = new Matrix4();
    const color = new Color();
    expect([0, 1, 2].map((i) => stand.getMatrixAt(i, matrix) && matrix.elements[12])).toEqual([0, 10, 20]);
    expect([0, 1, 2].map((i) => { stand.getColorAt(i, color); return color.getHex(); })).toEqual([0xff0000, 0x00ff00, 0x0000ff]);
  });

  it('stores each kind of tree once and only the corners it uses, casts no shadow, and is found by the camera as a whole', () => {
    const corners = (g: BoxGeometry | ConeGeometry) => new Set(g.index!.array).size;
    expect(stand.geometry.getAttribute('position').count).toBe(corners(box) + corners(cone));
    expect(stand.castShadow).toBe(false);
    expect(stand.boundingSphere!.center.x).toBeCloseTo(10, 0);
    expect(stand.boundingSphere!.radius).toBeGreaterThan(10);
  });
});
