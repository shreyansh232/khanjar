// Merged shapes put up in the scene with their materials.
import { Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import type { Rest } from './batch';
import { letGoOfLooks } from './lean';
import { NO_SHADOW, type MaterialKey } from './materials';
import { plantAll } from './plants';

/** A merged shape as an unmoving mesh. */
export function meshOf(key: MaterialKey, shape: BufferGeometry, material: Material, shadows: boolean): Mesh {
  const mesh = new Mesh(letGoOfLooks(shape), material);
  mesh.name = `world:${key}`;
  mesh.castShadow = shadows && !NO_SHADOW.has(key);
  mesh.receiveShadow = shadows;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** Everything a batch held, under `parent`. `shadows: false` suits distant scenery. */
export function putUp(parent: Object3D, { merged, plants }: Rest, materials: Record<MaterialKey, Material>, shadows: boolean): void {
  for (const { key, shape } of merged) parent.add(meshOf(key, shape, materials[key], shadows));
  if (plants.length) parent.add(plantAll(plants, materials.bark, shadows));
}
