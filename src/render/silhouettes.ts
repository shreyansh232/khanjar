// What stops the sky when its light is worked out: walls all of it, a tree crown or a stone lattice only its share.
import { DoubleSide, MeshBasicMaterial, type Material, type Mesh, type Object3D, type Texture } from 'three';

/** Draws a world's depth only, with materials that keep the holes of its own. */
export class Silhouettes {
  private readonly own = new Map<Mesh, Material | Material[]>();
  private readonly plain = new Map<Texture | null, MeshBasicMaterial>();

  constructor(world: Object3D) {
    world.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      this.own.set(mesh, mesh.material);
      const holes = holesOf(mesh.material);
      if (!this.plain.has(holes)) this.plain.set(holes, silhouette(holes));
    });
  }

  /** `draw` sees the silhouettes; nothing else does, since shaders may be compiling for the world's own materials between two drawings. */
  during(draw: () => void): void {
    for (const [mesh, material] of this.own) mesh.material = this.plain.get(holesOf(material))!;
    draw();
    for (const [mesh, material] of this.own) mesh.material = material;
  }

  dispose(): void {
    for (const material of this.plain.values()) material.dispose();
  }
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
