import { BoxGeometry, Group, Mesh, PlaneGeometry, Vector3 } from 'three';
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

describe('LensGrid', () => {
  it('finds an awning overhead, wherever on the map it hangs', () => {
    for (const [x, z] of [[0, 0], [-740.2, 512.7]]) {
      const grid = LensGrid.of(world(cloth(x, 2.7, z)));
      expect(grid.filled(x + 0.4, 2.7, z - 0.4)).toBe(true);
      expect(grid.filled(x + 3, 2.7, z)).toBe(false);
      expect(grid.hit(new Vector3(x, 1.8, z), new Vector3(0, 1, 0), 4)).toBeCloseTo(0.8, 0);
    }
  });

  it('ignores a thin rope and anything below head height', () => {
    const rope = new Mesh(new BoxGeometry(4, 0.01, 0.01, 12, 1, 1));
    rope.position.set(0, 3, 0);
    const grid = LensGrid.of(world(rope, cloth(8, 0.9, 0)));
    expect(grid.hit(new Vector3(0.3, 2, 0), new Vector3(0, 1, 0), 3)).toBe(3);
    expect(grid.filled(8, 0.9, 0)).toBe(false);
  });
});
