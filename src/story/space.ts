// What a scene's camera has to work around: the triangles that are really drawn near the action (curtains, door
// frames and lamps have no collision box, yet they fill a lens) and the collision boxes no camera may sit in.
import { InstancedMesh, Matrix4, Sphere, Vector3, type BatchedMesh, type Box3, type LOD, type Material, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import type { Collider } from '../core/collision';

export interface Space {
  /** Nothing drawn lies between `a` and `b`. */
  clear(a: Vector3, b: Vector3): boolean;
  /** A lens fits at `p`: outside every solid box, with nothing drawn within `radius`. */
  fits(p: Vector3, radius: number): boolean;
}

/** People are built under a root of this name; they are actors, not scenery. */
const CHARACTER_ROOT = 'character';
const BOX_MARGIN = 0.12;
/** Directions tried around a lens: the faces and corners of a cube. */
const AROUND = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new Vector3(x, y, z))))
  .filter((v) => v.lengthSq() === 1 || v.lengthSq() === 3).map((v) => v.normalize());

/** Everything drawn within `reach` of `center`, read once when a scene (or a new place in it) starts. */
export function spaceAround(scene: Object3D, colliders: readonly Collider[], center: Vector3, reach: number): Space {
  const near = new Sphere(center.clone(), reach);
  const triangles: number[] = [];
  collect(scene, near, triangles);
  const soup = new Float32Array(triangles);
  const boxes = colliders.map((c) => c.box).filter((b) => near.intersectsBox(b));
  return spaceOf(soup, boxes);
}

/** A space from raw triangles (nine numbers each) and boxes. */
export function spaceOf(soup: Float32Array, boxes: readonly Box3[]): Space {
  const clear = (a: Vector3, b: Vector3): boolean => {
    for (let i = 0; i < soup.length; i += 9) if (crosses(soup, i, a, b)) return false;
    return true;
  };
  return {
    clear,
    fits(p, radius) {
      if (boxes.some((b) => b.distanceToPoint(p) < BOX_MARGIN)) return false;
      return AROUND.every((d) => clear(p, TIP.copy(p).addScaledVector(d, radius)));
    },
  };
}

const TIP = new Vector3();

function collect(object: Object3D, near: Sphere, out: number[]): void {
  if (!object.visible || object.name === CHARACTER_ROOT) return;
  const mesh = object as Mesh;
  if (mesh.isMesh && !isBatched(mesh) && !(mesh as SkinnedMesh).isSkinnedMesh && isOpaque(mesh.material)) addMesh(mesh, near, out);
  // Of something drawn in steps of distance, the shapes for close by: the lens may still be far from where the scene plays.
  const parts = (object as LOD).isLOD ? [(object as LOD).levels[0].object] : object.children;
  for (const part of parts) collect(part, near, out);
}

/** Many shapes in one draw, none of them stored where it stands: far houses, which are read as near ones, and trees. */
const isBatched = (mesh: Mesh): boolean => (mesh as BatchedMesh).isBatchedMesh;

function isOpaque(material: Material | Material[]): boolean {
  return [material].flat().some((m) => m.visible && (!m.transparent || m.opacity > 0.5) && m.depthWrite);
}

function addMesh(mesh: Mesh, near: Sphere, out: number[]): void {
  if (!(mesh instanceof InstancedMesh)) {
    addTriangles(mesh, mesh.matrixWorld, near, out);
    return;
  }
  const placed = new Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, placed);
    addTriangles(mesh, placed.premultiply(mesh.matrixWorld), near, out);
  }
}

/** Adds the triangles of `mesh` that touch the sphere, in world space. */
function addTriangles(mesh: Mesh, world: Matrix4, near: Sphere, out: number[]): void {
  const { geometry } = mesh;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!BOUNDS.copy(geometry.boundingSphere!).applyMatrix4(world).intersectsSphere(near)) return;
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const corners = index ? index.count : position.count;
  const { x, y, z } = near.center;
  const r = near.radius;
  for (let i = 0; i + 2 < corners; i += 3) {
    for (let k = 0; k < 3; k++) CORNERS[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(world);
    const [a, b, c] = CORNERS;
    if (Math.min(a.x, b.x, c.x) > x + r || Math.max(a.x, b.x, c.x) < x - r) continue;
    if (Math.min(a.z, b.z, c.z) > z + r || Math.max(a.z, b.z, c.z) < z - r) continue;
    if (Math.min(a.y, b.y, c.y) > y + r || Math.max(a.y, b.y, c.y) < y - r) continue;
    out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
}

const BOUNDS = new Sphere();
const CORNERS = [new Vector3(), new Vector3(), new Vector3()];

/** Whether the segment a→b passes through triangle `i` of the soup, from either face (Möller–Trumbore). */
function crosses(t: Float32Array, i: number, a: Vector3, b: Vector3): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const e1x = t[i + 3] - t[i], e1y = t[i + 4] - t[i + 1], e1z = t[i + 5] - t[i + 2];
  const e2x = t[i + 6] - t[i], e2y = t[i + 7] - t[i + 1], e2z = t[i + 8] - t[i + 2];
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-9) return false;
  const sx = a.x - t[i], sy = a.y - t[i + 1], sz = a.z - t[i + 2];
  const u = (sx * px + sy * py + sz * pz) / det;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < 0 || u + v > 1) return false;
  const k = (e2x * qx + e2y * qy + e2z * qz) / det;
  return k > 0 && k < 1;
}
