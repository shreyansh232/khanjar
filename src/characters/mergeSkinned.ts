// Collapses a character's skinned parts (outfit pieces, head, eyes, hair) into one SkinnedMesh per texture
// and tint, all on the rig's single skeleton: far fewer draw calls and skeleton uploads per character.
import {
  BufferAttribute, BufferGeometry, Material, MeshStandardMaterial, Object3D, SkinnedMesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Poses reach beyond the rest pose the bounding sphere is measured in (arms up, rolling, climbing), metres. */
const BOUNDS_MARGIN = 0.6;
const KEPT_ATTRIBUTES = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'] as const;
/** Skinned parts that share a texture (by name: each GLB file loads its own copy) and tint share a draw call. */
const groupKey = (m: MeshStandardMaterial): string => `${m.map?.name ?? ''}:${m.color.getHex()}`;

/**
 * Replaces every SkinnedMesh under `rig` by merged ones. Parts must share the rig's bone order; the head and
 * face parts come from another model whose bind pose differs only slightly in the shoulders, which weigh
 * almost nothing there, so the first part's inverse bind matrices serve all of them.
 */
export function mergeSkinnedParts(rig: Object3D): SkinnedMesh[] {
  const parts: SkinnedMesh[] = [];
  rig.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) parts.push(o as SkinnedMesh); });
  if (parts.length === 0) return [];
  const reference = parts[0];
  const parent = reference.parent ?? rig;
  const groups = new Map<string, SkinnedMesh[]>();
  for (const part of parts) {
    const key = groupKey(part.material as MeshStandardMaterial);
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }
  const merged: SkinnedMesh[] = [];
  for (const members of groups.values()) {
    const mesh = new SkinnedMesh(mergedGeometry(members), mergedMaterial(members[0].material as MeshStandardMaterial));
    mesh.name = `skin:${(members[0].material as Material).name}`;
    mesh.bindMatrix.copy(reference.bindMatrix);
    mesh.bind(reference.skeleton, reference.bindMatrix);
    merged.push(mesh);
  }
  for (const part of parts) part.removeFromParent();
  for (const mesh of merged) parent.add(mesh);
  rig.updateWorldMatrix(true, true);
  for (const mesh of merged) {
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += BOUNDS_MARGIN;
  }
  return merged;
}

/** Plain geometry with only the skinned attributes, so parts from different files merge cleanly. */
function mergedGeometry(parts: readonly SkinnedMesh[]): BufferGeometry {
  const stripped = parts.map((part) => {
    const g = new BufferGeometry();
    for (const name of KEPT_ATTRIBUTES) g.setAttribute(name, part.geometry.getAttribute(name));
    g.setIndex(part.geometry.getIndex());
    return withoutUnusedVertices(g);
  });
  const geometry = mergeGeometries(stripped);
  if (!geometry) throw new Error('could not merge skinned parts');
  return geometry;
}

/** Head parts share the whole body's vertex buffers but draw a few triangles; keep only the vertices they use. */
function withoutUnusedVertices(source: BufferGeometry): BufferGeometry {
  const index = source.getIndex();
  if (!index) return source;
  const remap = new Map<number, number>();
  const used: number[] = [];
  const newIndex = Array.from(index.array, (old) => {
    let id = remap.get(old);
    if (id === undefined) { id = used.length; remap.set(old, id); used.push(old); }
    return id;
  });
  if (used.length === source.getAttribute('position').count) return source;
  const compact = new BufferGeometry();
  for (const name of KEPT_ATTRIBUTES) {
    const attribute = source.getAttribute(name);
    const { itemSize } = attribute;
    const array = new (attribute.array.constructor as new (n: number) => typeof attribute.array)(used.length * itemSize);
    used.forEach((old, i) => { for (let k = 0; k < itemSize; k++) array[i * itemSize + k] = attribute.array[old * itemSize + k]; });
    compact.setAttribute(name, new BufferAttribute(array, itemSize, attribute.normalized));
  }
  compact.setIndex(newIndex);
  return compact;
}

/** The part's material without vertex colours (they are all white in these models). */
function mergedMaterial(source: MeshStandardMaterial): Material {
  const copy = source.clone();
  copy.vertexColors = false;
  return copy;
}

/** SkeletonUtils.clone gives every skinned mesh its own Skeleton; one shared per character is updated and uploaded once. */
export function shareSkeleton(root: Object3D): void {
  let shared: SkinnedMesh['skeleton'] | null = null;
  root.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    if (shared) mesh.bind(shared, mesh.bindMatrix);
    else shared = mesh.skeleton;
  });
}
