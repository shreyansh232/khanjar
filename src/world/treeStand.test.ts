import { BoxGeometry, Color, ConeGeometry, Matrix4, MeshStandardMaterial, Raycaster, Vector3, type BufferAttribute, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { stepAt, TreeStand } from './treeStand';

const FROM = [0, 30, 100];
const [near, middle, far] = [new BoxGeometry(1, 1, 1, 4, 4, 4), new ConeGeometry(), new BoxGeometry()];
const tree = (x: number, color: number) => ({ shapes: [near, middle, far], matrix: new Matrix4().makeTranslation(x, 0, 0), color: new Color(color) });
const corners = (g: BufferGeometry) => new Set(g.index!.array).size;

describe('a stand of trees in one draw', () => {
  it('puts every tree in its own place with its own tint, and stores each shape once', () => {
    const stand = new TreeStand([tree(0, 0xff0000), tree(10, 0x00ff00), tree(20, 0x0000ff)], FROM, new MeshStandardMaterial());
    const [matrix, color] = [new Matrix4(), new Color()];
    expect([0, 1, 2].map((i) => stand.getMatrixAt(i, matrix).elements[12])).toEqual([0, 10, 20]);
    expect([0, 1, 2].map((i) => { stand.getColorAt(i, color); return color.getHex(); })).toEqual([0xff0000, 0x00ff00, 0x0000ff]);
    expect(stand.geometry.getAttribute('position').count).toBe(corners(near) + corners(middle) + corners(far));
  });

  it('can still be met by a ray once its looks are only on the graphics card', () => {
    const stand = new TreeStand([tree(5, 0xffffff)], FROM, new MeshStandardMaterial());
    for (const numbers of [...Object.values(stand.geometry.attributes), stand.geometry.index!]) (numbers as BufferAttribute).onUploadCallback();
    expect(stand.geometry.getAttribute('normal').array.length).toBe(0);
    expect(new Raycaster(new Vector3(0, 0.1, 0.1), new Vector3(1, 0, 0)).intersectObject(stand)[0].distance).toBeCloseTo(4.5);
  });

  it('gives each tree the shape for its own distance', () => {
    const stand = new TreeStand([tree(0, 0xffffff), tree(50, 0xffffff), tree(150, 0xffffff)], FROM, new MeshStandardMaterial());
    const drawn = () => [0, 1, 2].map((i) => stand.getGeometryIdAt(i));
    stand.look(new Vector3(0, 0, 0));
    const [a, b, c] = drawn();
    expect(new Set([a, b, c]).size).toBe(3);
    stand.look(new Vector3(150, 0, 0));
    expect(drawn()).toEqual([c, c, a]);
  });

  it('does not flicker between two shapes on the line', () => {
    expect(stepAt(29, FROM, 0)).toBe(0);
    expect(stepAt(30, FROM, 0)).toBe(1);
    expect(stepAt(29, FROM, 1)).toBe(1);
    expect(stepAt(27, FROM, 1)).toBe(0);
    expect(stepAt(500, FROM, 0)).toBe(2);
  });
});
