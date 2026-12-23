// A second opinion on the camera work, independent of the code that chose it: three's own ray and triangle maths
// against everything really drawn near a place (people apart). Served by Vite and imported inside the page by e2e.
import { Box3, Ray, Raycaster, Triangle, Vector3, type Camera, type Mesh, type Object3D } from 'three';
import { Performer } from '../../src/story/performer';

/** Reads the set within `reach` of `center` once; the function returned says how much of a face the lens can see. */
export function sightAround(scene: Object3D, center: Vector3, reach = 8): (camera: Camera, face: readonly [number, number, number]) => number {
  const near = new Box3().setFromCenterAndSize(center, new Vector3(reach, reach, reach).multiplyScalar(2));
  const set: Triangle[] = [];
  gather(scene, near, set);
  return (camera, face) => {
    const eye = camera.getWorldPosition(new Vector3());
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const spots = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.07], [0, -0.07]] as const;
    const clear = spots.filter(([r, u]) => {
      const to = new Vector3(...face).addScaledVector(right, r).addScaledVector(up, u);
      const ray = new Ray(eye, to.clone().sub(eye).normalize());
      const far = eye.distanceTo(to) - 0.02;
      return !set.some((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, HIT)?.distanceTo(eye) ?? Infinity) < far);
    });
    return clear.length / spots.length;
  };
}

/** Mouth, chin and the corners of the mouth, from the middle of the face, across and up, m. */
const MOUTH = [[0, -0.03], [0, -0.045], [0.03, -0.045], [-0.03, -0.045], [0, -0.06], [0, -0.075]] as const;

/** How a man's face lies, and 0..1 of his mouth that what he wears on his head leaves open to the lens. */
export function faceOf(body: Object3D, camera: Camera): { sky: number; mouth: number } {
  const { at, dir, up } = new Performer(body).face();
  const across = new Vector3().crossVectors(up, dir).normalize();
  const worn: Object3D[] = [];
  body.getObjectByName('Head')?.traverse((o) => { if ((o as Mesh).isMesh) worn.push(o); });
  const eye = camera.getWorldPosition(new Vector3());
  const open = MOUTH.filter(([x, y]) => {
    const to = at.clone().addScaledVector(across, x).addScaledVector(up, y).addScaledVector(dir, 0.02);
    return !new Raycaster(eye, to.clone().sub(eye).normalize(), 0.01, eye.distanceTo(to) - 0.01).intersectObjects(worn, false).length;
  });
  return { sky: dir.y, mouth: open.length / MOUTH.length };
}

const HIT = new Vector3();

function gather(object: Object3D, near: Box3, out: Triangle[]): void {
  if (!object.visible || object.name === 'character') return;
  const mesh = object as Mesh;
  if (mesh.isMesh) {
    mesh.updateWorldMatrix(true, false);
    const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const position = flat.getAttribute('position');
    for (let i = 0; i < position.count; i += 3) {
      const t = new Triangle().setFromAttributeAndIndices(position, i, i + 1, i + 2);
      for (const corner of [t.a, t.b, t.c]) corner.applyMatrix4(mesh.matrixWorld);
      if (near.intersectsTriangle(t)) out.push(t);
    }
  }
  for (const child of object.children) gather(child, near, out);
}
