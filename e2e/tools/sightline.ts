// A second opinion on the camera work, independent of the code that chose it: three's own ray and triangle maths
// against everything really drawn near a place and against people as their bodies and clothes hang at that moment, not
// as the rough shapes the camera reckons with. Served by Vite and imported inside the page by e2e.
import { Box3, Ray, Triangle, Vector3, type Camera, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { Performer } from '../../src/story/performer';

/** Where a head is looked for, from the middle of the face, across the view and up it, m. */
const SPOTS = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.07], [0, -0.07]] as const;

/** 0..1: how much of a face nothing in `before` hides from the lens. */
function past(before: readonly Triangle[], camera: Camera, face: Vector3): number {
  const eye = camera.getWorldPosition(new Vector3());
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const clear = SPOTS.filter(([r, u]) => {
    const to = face.clone().addScaledVector(right, r).addScaledVector(up, u);
    const ray = new Ray(eye, to.clone().sub(eye).normalize());
    const far = eye.distanceTo(to) - 0.02;
    return !before.some((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, HIT)?.distanceTo(eye) ?? Infinity) < far);
  });
  return clear.length / SPOTS.length;
}

/** Reads the set within `reach` of `center` once; the function returned says how much of a face the lens can see. */
export function sightAround(scene: Object3D, center: Vector3, reach = 8): (camera: Camera, face: readonly [number, number, number]) => number {
  const near = new Box3().setFromCenterAndSize(center, new Vector3(reach, reach, reach).multiplyScalar(2));
  const set: Triangle[] = [];
  gather(scene, near, set);
  return (camera, face) => past(set, camera, new Vector3(...face));
}

/** 0..1: how much of a face no other man's body, clothes or weapon hides from the lens. */
export function pastOthers(others: readonly Object3D[], camera: Camera, face: readonly [number, number, number]): number {
  return Math.min(1, ...others.map((other) => past(asHeStands(other), camera, new Vector3(...face))));
}

/** Whether a body is on show at all: a face can be framed and lit without it. */
export function onShow(body: Object3D | null): boolean {
  return !body || (body.visible && onShow(body.parent));
}

/** From the middle of the face, across and up, m: both eyes; the lips, the corners of the mouth and the chin. */
const EYES = [[0.032, 0.035], [-0.032, 0.035]] as const;
/** Cosine between his gaze and the way to the lens, some 95 degrees: from there on a cheek is all there is to see. */
const PAST_PROFILE = -0.09;
const MOUTH = [[0, -0.025], [0.02, -0.03], [-0.02, -0.03], [0, -0.035], [0, -0.045], [0, -0.055]] as const;

/**
 * How a man's face lies, and 0..1 of his eyes and of his mouth that his clothes leave free: of as much as his bare head
 * shows from there, for in profile the far eye and the far half of the mouth are hidden by nobody's fault. 0 past his profile.
 */
export function faceOf(body: Object3D, camera: Camera): { sky: number; eyes: number; mouth: number } {
  const { at, dir, up } = new Performer(body).face();
  const across = new Vector3().crossVectors(up, dir).normalize();
  const { cloth, skin } = wornNear(body, at);
  const eye = camera.getWorldPosition(new Vector3());
  const free = (what: readonly Triangle[]) => ([x, y]: readonly [number, number]): boolean => {
    const to = at.clone().addScaledVector(across, x).addScaledVector(up, y).addScaledVector(dir, 0.02);
    const ray = new Ray(eye, to.clone().sub(eye).normalize());
    const far = eye.distanceTo(to) - 0.012;
    return !what.some((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, HIT)?.distanceTo(eye) ?? Infinity) < far);
  };
  const turnedAway = dir.dot(eye.clone().sub(at).normalize()) < PAST_PROFILE;
  const open = (points: readonly (readonly [number, number])[]): number => {
    if (turnedAway) return 0;
    const bare = points.filter(free(skin));
    return bare.length ? bare.filter(free(cloth)).length / bare.length : 0;
  };
  return { sky: dir.y, eyes: open(EYES), mouth: open(MOUTH) };
}

/** Cloth farther from the face than this cannot hang before it, m; and how far a man moves before his clothes are read again, m. */
const DRAPE = 0.6;
const STIRRED = 0.01;
interface Worn { readonly at: Vector3; readonly cloth: readonly Triangle[]; readonly skin: readonly Triangle[] }
const READ = new WeakMap<Object3D, Worn>();

/** What a man wears around his face, turban and shawl, as it hangs now; and his own head, which hides his face from behind. */
function wornNear(body: Object3D, at: Vector3): Worn {
  const known = READ.get(body);
  if (known && known.at.distanceTo(at) < STIRRED) return known;
  const [cloth, skin] = ['garment', 'skin'].map((part) => asItHangs(body.getObjectByName(part) as SkinnedMesh, at));
  if (cloth.length === 0 || skin.length === 0) throw new Error('nothing near his face: the check would pass whatever hid it');
  const worn = { at: at.clone(), cloth, skin };
  READ.set(body, worn);
  return worn;
}

const STANCE = ['Head', 'pelvis', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r'];
const STOOD = new WeakMap<Object3D, { readonly stance: readonly Vector3[]; readonly all: readonly Triangle[] }>();

/** Everything of a man that is drawn, where it is now. */
function asHeStands(body: Object3D): readonly Triangle[] {
  const stance = STANCE.map((bone) => body.getObjectByName(bone)!.getWorldPosition(new Vector3()));
  const known = STOOD.get(body);
  if (known && known.stance.every((was, i) => was.distanceTo(stance[i]) < STIRRED)) return known.all;
  const all: Triangle[] = [];
  body.traverseVisible((part) => {
    if ((part as SkinnedMesh).isMesh) all.push(...asItHangs(part as SkinnedMesh, stance[0], Infinity));
  });
  STOOD.set(body, { stance, all });
  return all;
}

/** The triangles of a mesh within `reach` of `at`, moved by its bones. */
function asItHangs(mesh: SkinnedMesh, at: Vector3, reach = DRAPE): Triangle[] {
  const { index, attributes: { position } } = mesh.geometry;
  const hung = Array.from({ length: position.count }, (_, i) => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld));
  const cloth: Triangle[] = [];
  for (let i = 0; i < (index ?? position).count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((k) => hung[index?.getX(k) ?? k]);
    if (a.distanceTo(at) < reach) cloth.push(new Triangle(a, b, c));
  }
  return cloth;
}

/** The picture between the letterbox bars, from its middle, as a share of half the screen. */
const PICTURE = { x: 1, y: 0.78 };
/** From the middle of a face up to the top of the turban, m. */
const CROWN = 0.2;

/** From the hips up: any of it in the picture makes it a picture of that man, and not of a knee or a hand. */
const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03'];

/** The parts of a man's trunk that are in the picture without all of his head; none when he is whole, or not in it. */
export function headless(body: Object3D, camera: Camera): [number, number, number][] {
  const inside = (point: Vector3): boolean => {
    const { x, y, z } = point.clone().project(camera);
    return z < 1 && Math.abs(x) < PICTURE.x && Math.abs(y) < PICTURE.y;
  };
  const { at, up } = new Performer(body).face();
  if (inside(at) && inside(at.clone().addScaledVector(up, CROWN))) return [];
  return TRUNK.map((bone) => body.getObjectByName(bone)!.getWorldPosition(new Vector3())).filter(inside).map((p) => p.toArray());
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
