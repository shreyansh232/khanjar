import { Box3, Group, Mesh, MeshBasicMaterial, Triangle, Vector3, type BufferAttribute, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import { Batcher } from './batch';
import { addFort } from './fort';
import { BLOCKS } from './fortBlocks';
import { DOOR, NORMALS, SIDES, thickOf } from './fortBuild';
import type { MaterialKey } from './materials';

/** The middle of each ground or upper opening, from just inside the room to just past the outer face. */
const doorways = BLOCKS.flatMap((b) => SIDES.filter((side) => b[side].wall).flatMap((side) => (b[side].doors ?? []).map((door) => {
  const n = NORMALS[side];
  const face = n.z > 0 ? b.z1 : n.z < 0 ? b.z0 : n.x > 0 ? b.x1 : b.x0;
  const across = [face - (n.x + n.z) * (thickOf(b) + 0.06), face + (n.x + n.z) * 0.06].sort((p, q) => p - q);
  const half = (door.w ?? DOOR.w) / 2 - 0.2;
  const sill = (door.y0 ?? 0) + 0.3;
  const min = n.z !== 0 ? new Vector3(door.at - half, sill, across[0]) : new Vector3(across[0], sill, door.at - half);
  const max = n.z !== 0 ? new Vector3(door.at + half, sill + 1.5, across[1]) : new Vector3(across[1], sill + 1.5, door.at + half);
  return [`${b.id} ${side} at ${door.at}`, new Box3(min, max)] as const;
})));

/** Every triangle of the fort as it is drawn, with the name of its paint. */
function drawn(): { paint: string; triangle: Triangle }[] {
  const materials = new Proxy({} as Record<MaterialKey, Material>, { get: (_, key: string) => Object.assign(new MeshBasicMaterial(), { name: key }) });
  const batch = new Batcher();
  batch.plant = () => undefined;
  addFort(batch);
  const fort = new Group();
  batch.build(fort, materials, false);
  return fort.children.flatMap((mesh) => {
    const { geometry, material } = mesh as Mesh;
    const position = geometry.getAttribute('position') as BufferAttribute;
    const index = geometry.index!;
    return Array.from({ length: index.count / 3 }, (_, i) => {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, index.getX(i * 3 + k)));
      return { paint: (material as Material).name, triangle: new Triangle(a, b, c) };
    });
  });
}

describe('the doorways of the fort', () => {
  const triangles = drawn();

  // What is only drawn has no collider: hung across a doorway, it is a wall or a rail you can walk through.
  it.each(doorways)('has nothing drawn across it: %s', (_, opening) => {
    const across = triangles.filter(({ triangle }) => opening.intersectsTriangle(triangle));
    const found = across.map(({ paint, triangle }) => `${paint} at ${triangle.getMidpoint(new Vector3()).toArray().map((n) => n.toFixed(2))}`);
    expect([...new Set(found)].slice(0, 6)).toEqual([]);
  });
});
