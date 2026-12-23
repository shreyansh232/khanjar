// A second opinion on the camera work, independent of the code that chose it: casts rays with three against every
// mesh really drawn (people apart) from the lens to a face. Served by Vite and imported inside the page by e2e.
import { Raycaster, Vector3, type Camera, type Mesh, type Object3D } from 'three';

/** Fraction of rays (middle of the face and four points round it) that arrive without touching the set. */
export function clearSight(scene: Object3D, camera: Camera, face: readonly [number, number, number]): number {
  const meshes: Object3D[] = [];
  const gather = (o: Object3D): void => {
    if (!o.visible || o.name === 'character') return;
    if ((o as Mesh).isMesh) meshes.push(o);
    o.children.forEach(gather);
  };
  gather(scene);
  const eye = camera.getWorldPosition(new Vector3());
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const spots = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.07], [0, -0.07]] as const;
  const clear = spots.filter(([r, u]) => {
    const to = new Vector3(...face).addScaledVector(right, r).addScaledVector(up, u).sub(eye);
    const far = to.length();
    const ray = new Raycaster(eye, to.normalize(), 0.05, far - 0.02);
    ray.camera = camera;
    return ray.intersectObjects(meshes, false).length === 0;
  });
  return clear.length / spots.length;
}
