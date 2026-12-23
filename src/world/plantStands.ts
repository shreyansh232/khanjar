// Many trees of different kinds in one draw, for stands seen from afar.
import { BatchedMesh, Float32BufferAttribute, type BufferGeometry, type Color, type Material, type Matrix4 } from 'three';

export interface Standing {
  readonly geometry: BufferGeometry;
  readonly matrix: Matrix4;
  readonly color: Color;
}

/** One draw of all `shapes`; each different geometry is stored once. Casts no shadow: it stands beyond the shadow maps. */
export function plantStand(shapes: readonly Standing[], material: Material): BatchedMesh {
  const kinds = [...new Set(shapes.map((s) => s.geometry))].map(used);
  const sources = [...new Set(shapes.map((s) => s.geometry))];
  const total = (count: (g: BufferGeometry) => number) => kinds.reduce((sum, g) => sum + count(g), 0);
  const mesh = new BatchedMesh(shapes.length, total((g) => g.getAttribute('position').count), total((g) => g.index!.count), material);
  // The whole stand is drawn or left out together, so the list of trees is put together once and then left alone.
  mesh.perObjectFrustumCulled = false;
  mesh.sortObjects = false;
  const ids = kinds.map((g) => mesh.addGeometry(g));
  for (const { geometry, matrix, color } of shapes) {
    const id = mesh.addInstance(ids[sources.indexOf(geometry)]);
    mesh.setMatrixAt(id, matrix);
    mesh.setColorAt(id, color);
  }
  mesh.computeBoundingSphere();
  return mesh;
}

/** The shape without the corners its triangles no longer use. */
function used(source: BufferGeometry): BufferGeometry {
  const old = source.index!.array;
  const kept = [...new Set(old)];
  const place = new Map(kept.map((from, to) => [from, to]));
  const out = source.clone();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const { itemSize } = attribute;
    const values = kept.flatMap((i) => Array.from({ length: itemSize }, (_, k) => attribute.getComponent(i, k)));
    out.setAttribute(name, new Float32BufferAttribute(values, itemSize));
  }
  out.setIndex(Array.from(old, (i) => place.get(i)!));
  return out;
}
