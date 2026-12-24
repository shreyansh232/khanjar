// Puts the world's textures in the order the player will meet them, from where everything stands: new scenery and new
// materials take their place by themselves.
import { Vector3, type Material, type Mesh, type Object3D, type Texture } from 'three';
import { rankPictures, texturesOf } from './pictures';

const CENTRE = new Vector3();

/** Has every texture drawn under `world` fetched by the distance (m) from `start` to the nearest thing that wears it. */
export function fetchNearestFirst(world: Object3D, start: Vector3): void {
  const distance = new Map<Texture, number>();
  world.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const { geometry } = mesh;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    const away = Math.max(1, CENTRE.copy(center).applyMatrix4(mesh.matrixWorld).distanceTo(start) - radius);
    for (const material of [mesh.material].flat() as Material[]) {
      for (const texture of texturesOf(material)) distance.set(texture, Math.min(distance.get(texture) ?? Infinity, away));
    }
  });
  rankPictures(distance);
}
