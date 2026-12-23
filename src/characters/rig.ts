// Skeleton plumbing: one skeleton per character, and props pinned to its bones.
import { Matrix4, Object3D, type SkinnedMesh, Vector3 } from 'three';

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
