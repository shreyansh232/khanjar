// Skeleton plumbing: merging skinned parts onto one skeleton and pinning props to bones.
import { AnimationClip, BufferGeometry, Matrix4, Object3D, Skeleton, SkinnedMesh, Vector3 } from 'three';

/** Bones whose triangles make up the head (and neck) of a full body mesh. */
export const HEAD_BONES = ['Head', 'neck_01'];

/**
 * Indices of triangles whose three vertices are all driven mostly by `keep` bones.
 * Used to cut the head out of a full body so it can sit on top of an outfit.
 */
export function trianglesForBones(
  index: ArrayLike<number>, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number>, keep: ReadonlySet<number>,
): number[] {
  const dominant = (v: number): number => {
    let best = 0;
    for (let k = 1; k < 4; k++) if (skinWeight[v * 4 + k] > skinWeight[v * 4 + best]) best = k;
    return skinIndex[v * 4 + best];
  };
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    if (tri.every((v) => keep.has(dominant(v)))) out.push(...tri);
  }
  return out;
}

/** A geometry sharing `source`'s vertex buffers but drawing only the head triangles. */
export function headOnlyGeometry(source: BufferGeometry, skeleton: Skeleton): BufferGeometry {
  const keep = new Set(HEAD_BONES.map((n) => skeleton.bones.findIndex((b) => b.name === n)).filter((i) => i >= 0));
  const index = source.getIndex();
  const skinIndex = source.getAttribute('skinIndex');
  const skinWeight = source.getAttribute('skinWeight');
  if (!index || !skinIndex || !skinWeight) throw new Error('body mesh is not indexed and skinned');
  const head = new BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) head.setAttribute(name, attr);
  head.setIndex(trianglesForBones(index.array, skinIndex.array, skinWeight.array, keep));
  head.computeBoundingSphere();
  return head;
}

/** Re-points a skinned mesh at same-named bones under `rigRoot`, keeping its own inverse binds. */
export function rebind(mesh: SkinnedMesh, rigRoot: Object3D): void {
  const bones = mesh.skeleton.bones.map((b) => {
    const target = rigRoot.getObjectByName(b.name);
    if (!target) throw new Error(`bone ${b.name} missing from rig`);
    return target;
  });
  mesh.bind(new Skeleton(bones as typeof mesh.skeleton.bones, mesh.skeleton.boneInverses), mesh.bindMatrix);
}

/** Parents `prop` to `bone` so that, in the current (rest) pose, it sits at `world`. */
export function attachAtWorld(bone: Object3D, prop: Object3D, world: Matrix4): void {
  bone.updateWorldMatrix(true, false);
  prop.matrixAutoUpdate = true;
  new Matrix4().copy(bone.matrixWorld).invert().multiply(world)
    .decompose(prop.position, prop.quaternion, prop.scale);
  bone.add(prop);
}

export function worldPosition(root: Object3D, name: string): Vector3 {
  const bone = root.getObjectByName(name);
  if (!bone) throw new Error(`bone ${name} missing`);
  return bone.getWorldPosition(new Vector3());
}

/** A copy of `clip` with the hip translation scaled, fitting clips to longer or shorter legs. */
export function scalePelvis(clip: AnimationClip, ratio: number): AnimationClip {
  const copy = clip.clone();
  for (const track of copy.tracks) {
    if (track.name !== 'pelvis.position') continue;
    track.values = track.values.map((x) => x * ratio);
  }
  return copy;
}
