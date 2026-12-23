import { BatchedMesh, BoxGeometry, Group, InstancedMesh, LOD, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LensGrid } from './lensGrid';

/** A flat cloth 2 x 2 m at height `y`, cut small like the drawn awnings, centred on (x, z). */
function cloth(x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(new PlaneGeometry(2, 2, 4, 4).rotateX(-Math.PI / 2));
  mesh.position.set(x, y, z);
  return mesh;
}

const world = (...meshes: Mesh[]): Group => {
  for (const mesh of meshes) mesh.receiveShadow = true;
  return new Group().add(...meshes);
};

/** The grid with everything round (`x`, `z`) read. */
const allOf = (scene: Group, x = 0, z = 0): LensGrid => {
  const grid = new LensGrid(scene);
  grid.read(x, z);
  return grid;
};

describe('LensGrid', () => {
  it('finds an awning overhead, wherever on the map it hangs', () => {
    for (const [x, z] of [[0, 0], [-740.2, 512.7]]) {
      const grid = allOf(world(cloth(x, 2.7, z)), x, z);
      expect(grid.filled(x + 0.4, 2.7, z - 0.4)).toBe(true);
      expect(grid.filled(x + 3, 2.7, z)).toBe(false);
      expect(grid.hit(new Vector3(x, 1.8, z), new Vector3(0, 1, 0), 4)).toBeCloseTo(0.8, 0);
    }
  });

  it('ignores a thin rope and anything below head height', () => {
    const rope = new Mesh(new BoxGeometry(4, 0.01, 0.01, 12, 1, 1));
    rope.position.set(0, 3, 0);
    const grid = allOf(world(rope, cloth(8, 0.9, 0)));
    expect(grid.hit(new Vector3(0.3, 2, 0), new Vector3(0, 1, 0), 3)).toBe(3);
    expect(grid.filled(8, 0.9, 0)).toBe(false);
  });

  it('finds every copy of an instanced shape where it stands, and none at the origin of the shape', () => {
    const boughs = new InstancedMesh(new BoxGeometry(0.4, 3, 0.4, 1, 8, 1), new MeshBasicMaterial(), 2);
    boughs.setMatrixAt(0, new Matrix4().makeTranslation(5, 1.5, 0));
    boughs.setMatrixAt(1, new Matrix4().makeTranslation(-5, 1.5, 0));
    boughs.position.z = 20;
    boughs.visible = false; // the boughs of the trees are there for the camera only
    const grid = allOf(world(boughs));
    expect([grid.filled(5.2, 2, 20), grid.filled(-5.2, 2, 20), grid.filled(0.2, 2, 20)]).toEqual([true, true, false]);
    expect(grid.hit(new Vector3(0, 2, 20), new Vector3(1, 0, 0), 9)).toBeCloseTo(4.8, 0);
  });

  it('looks through a crown that thins out, and reads one degree of detail only', () => {
    const crown = cloth(0, 2.7, 0);
    crown.material = Object.assign(new MeshBasicMaterial(), { userData: { thinsOut: true } });
    const [near, far] = [cloth(8, 2.7, 0), cloth(16, 2.7, 0)];
    const lod = new LOD().addLevel(world(near), 0).addLevel(world(far), 50);
    const all = world(crown);
    all.add(lod);
    const grid = allOf(all);
    expect([grid.filled(0.4, 2.7, 0.4), grid.filled(8.4, 2.7, 0.4), grid.filled(16.4, 2.7, 0.4)]).toEqual([false, true, false]);
  });

  it('leaves out what is drawn in one batch: the town far off, whose shapes stand at no place of their own', () => {
    const town = new BatchedMesh(1, 100, 200, new MeshBasicMaterial());
    town.addInstance(town.addGeometry(cloth(0, 0, 0).geometry.translate(0, 2.7, 0)));
    town.receiveShadow = true;
    expect(allOf(new Group().add(town)).filled(0.4, 2.7, 0.4)).toBe(false);
  });

  it('reads what stands nearest first, a slice at a time, and nothing out of reach', () => {
    const near = cloth(4, 2.7, 0);
    const grid = new LensGrid(world(cloth(20, 2.7, 0), near, cloth(200, 2.7, 0)));
    const seen = (x: number): boolean => grid.filled(x + 0.4, 2.7, 0.4);
    grid.read(0, 0, 0);
    expect(seen(4)).toBe(false); // no time given: nothing read
    let slices = 0;
    while (!seen(4) || !seen(20)) {
      grid.read(0, 0, 0.0001);
      if (seen(20)) expect(seen(4)).toBe(true);
      if (++slices > 1e5) throw new Error('never read');
    }
    grid.read(0, 0);
    expect(seen(200)).toBe(false);
    grid.read(190, 0);
    expect(seen(200)).toBe(true);
  });
});
