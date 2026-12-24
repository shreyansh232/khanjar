// What stops the sky when its light is worked out: walls all of it, a tree crown or a stone lattice only its share.
import { DoubleSide, MeshBasicMaterial, type Material, type Mesh, type Object3D, type Texture } from 'three';

/** Dresses `world` for drawing its depth only. Call what comes back to give everything its own material again. */
export function wearSilhouettes(world: Object3D): () => void {
  const own = new Map<Mesh, Material | Material[]>();
  const made = new Map<Texture | null, MeshBasicMaterial>();
  world.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    own.set(mesh, mesh.material);
    const holes = holesOf(mesh.material);
    if (!made.has(holes)) made.set(holes, silhouette(holes));
    mesh.material = made.get(holes)!;
  });
  return () => {
    for (const [mesh, material] of own) mesh.material = material;
    for (const material of made.values()) material.dispose();
  };
}

/** The picture that cuts holes into a surface, if one does. */
function holesOf(material: Material | Material[]): Texture | null {
  const { alphaTest, map } = material as Material & { map?: Texture | null };
  return alphaTest > 0 && map ? map : null;
}

/** From a kilometre of town a leaf is far smaller than a pixel: `alphaHash` keeps as many of those as the leaves would cover. */
function silhouette(holes: Texture | null): MeshBasicMaterial {
  return new MeshBasicMaterial({ side: DoubleSide, colorWrite: false, ...(holes && { map: holes, alphaHash: true }) });
}
