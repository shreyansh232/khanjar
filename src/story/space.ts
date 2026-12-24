// What a scene's camera has to work around: the triangles that are really drawn near the action (curtains, door
// frames and lamps have no collision box, yet they fill a lens) and the collision boxes no camera may sit in.
import { Box3, InstancedMesh, Matrix4, Sphere, Vector3, type BatchedMesh, type LOD, type Material, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import type { Collider } from '../core/collision';

export interface Space {
  /** Nothing drawn lies between `a` and `b`. */
  clear(a: Vector3, b: Vector3): boolean;
  /** A lens fits at `p`: outside every solid box, with nothing drawn within `radius`. */
  fits(p: Vector3, radius: number): boolean;
}

/** A space that also counts the triangles its answers have cost so far. */
export interface CountedSpace extends Space { readonly looked: number }

/** People are built under a root of this name; they are actors, not scenery. */
const CHARACTER_ROOT = 'character';
const BOX_MARGIN = 0.12;
/** Directions tried around a lens: the faces and corners of a cube. */
const AROUND = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new Vector3(x, y, z))))
  .filter((v) => v.lengthSq() === 1 || v.lengthSq() === 3).map((v) => v.normalize());

/** Everything drawn within `reach` of `center`, read once when a scene (or a new place in it) starts. */
export function spaceAround(scene: Object3D, colliders: readonly Collider[], center: Vector3, reach: number): CountedSpace {
  const near = new Sphere(center.clone(), reach);
  const triangles: number[] = [];
  collect(scene, near, triangles);
  const soup = new Float32Array(triangles);
  const boxes = colliders.map((c) => c.box).filter((b) => near.intersectsBox(b));
  return spaceOf(soup, boxes);
}

/** A space from raw triangles (nine numbers each) and boxes. */
export function spaceOf(soup: Float32Array, boxes: readonly Box3[]): CountedSpace {
  const tree = new TriangleTree(soup);
  const clear = (a: Vector3, b: Vector3): boolean => !tree.hit(a, b);
  return {
    get looked() { return tree.looked; },
    clear,
    fits(p, radius) {
      if (boxes.some((b) => b.distanceToPoint(p) < BOX_MARGIN)) return false;
      return AROUND.every((d) => clear(p, TIP.copy(p).addScaledVector(d, radius)));
    },
  };
}

const TIP = new Vector3();

/** So few triangles are looked at one by one. */
const LEAF = 6;
/** Boxes are this much larger than what is in them, m, so that rounding never hides a triangle that a line does cross. */
const PAD = 1e-3;
/** Numbers in a node's box: its least corner, then its greatest. */
const BOX = 6;
/** With fewer than this share on one side of the middle, a node is cut into equal halves instead: it bounds the depth. */
const LOPSIDED = 1 / 8;

/**
 * Finds the triangles a line may cross without going through all of them: there are up to 66,000 round a scene in the
 * palace, and a search for a view that is not there asks for thousands of lines. Triangles are halved again and again
 * by where their middles lie, and a line looks only into the boxes it passes. The answer is that of the plain loop.
 */
class TriangleTree {
  looked = 0;
  private readonly order: Uint32Array;
  private readonly boxes: Float32Array;
  /** For each node its first triangle, and how many it holds itself; 0 for one that only has two halves. */
  private readonly from: Uint32Array;
  private readonly holds: Uint32Array;
  /** A node's first half follows it directly; this is where its second is. */
  private readonly second: Uint32Array;
  private nodes = 0;
  /** What stopped the last line: the next one is mostly close to it. */
  private last = -1;
  private readonly stack = new Uint32Array(128);

  constructor(private readonly soup: Float32Array) {
    const count = soup.length / 9;
    this.order = new Uint32Array(count);
    const middles = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.order[i] = i;
      for (let k = 0; k < 3; k++) middles[i * 3 + k] = (soup[i * 9 + k] + soup[i * 9 + 3 + k] + soup[i * 9 + 6 + k]) / 3;
    }
    const most = Math.max(1, count * 2);
    this.boxes = new Float32Array(most * BOX);
    this.from = new Uint32Array(most);
    this.holds = new Uint32Array(most);
    this.second = new Uint32Array(most);
    if (count) this.grow(middles, 0, count);
  }

  /** Whether the line from `a` to `b` passes through any triangle. */
  hit(a: Vector3, b: Vector3): boolean {
    if (this.last >= 0 && this.crossesAt(this.last, a, b)) return true;
    const { stack, holds, from, second, order, boxes } = this;
    const [sx, sy, sz, dx, dy, dz] = [a.x + b.x, a.y + b.y, a.z + b.z, b.x - a.x, b.y - a.y, b.z - a.z];
    let waiting = this.nodes ? 1 : 0;
    stack[0] = 0;
    while (waiting) {
      const node = stack[--waiting];
      if (misses(boxes, node * BOX, sx, sy, sz, dx, dy, dz)) continue;
      if (!holds[node]) {
        stack[waiting++] = second[node];
        stack[waiting++] = node + 1;
        continue;
      }
      for (let i = from[node]; i < from[node] + holds[node]; i++) {
        if (!this.crossesAt(order[i], a, b)) continue;
        this.last = order[i];
        return true;
      }
    }
    return false;
  }

  /** Makes the node of the triangles `start` to `end` in the order, and everything under it. */
  private grow(middles: Float32Array, start: number, end: number): number {
    const node = this.nodes++;
    if (end - start <= LEAF) {
      this.from[node] = start;
      this.holds[node] = end - start;
      this.enclose(node, start, end);
      return node;
    }
    const cut = this.divide(middles, start, end);
    const first = this.grow(middles, start, cut);
    const second = this.second[node] = this.grow(middles, cut, end);
    const { boxes } = this;
    for (let k = 0; k < 3; k++) {
      boxes[node * BOX + k] = Math.min(boxes[first * BOX + k], boxes[second * BOX + k]);
      boxes[node * BOX + 3 + k] = Math.max(boxes[first * BOX + 3 + k], boxes[second * BOX + 3 + k]);
    }
    return node;
  }

  /** Sorts the triangles to either side of the middle of their longest extent; returns where the second side begins. */
  private divide(middles: Float32Array, start: number, end: number): number {
    const { order } = this;
    let [axis, longest, middle] = [0, -1, 0];
    for (let k = 0; k < 3; k++) {
      let [least, most] = [Infinity, -Infinity];
      for (let i = start; i < end; i++) {
        const at = middles[order[i] * 3 + k];
        if (at < least) least = at;
        if (at > most) most = at;
      }
      if (most - least > longest) [axis, longest, middle] = [k, most - least, (least + most) / 2];
    }
    let cut = start;
    for (let i = start; i < end; i++) {
      if (middles[order[i] * 3 + axis] >= middle) continue;
      const small = order[i];
      order[i] = order[cut];
      order[cut++] = small;
    }
    const fewest = (end - start) * LOPSIDED;
    return cut - start < fewest || end - cut < fewest ? (start + end) >> 1 : cut;
  }

  private enclose(node: number, start: number, end: number): void {
    for (let k = 0; k < 3; k++) {
      let [least, most] = [Infinity, -Infinity];
      for (let i = start; i < end; i++) {
        for (let corner = 0; corner < 9; corner += 3) {
          const at = this.soup[this.order[i] * 9 + corner + k];
          if (at < least) least = at;
          if (at > most) most = at;
        }
      }
      this.boxes[node * BOX + k] = least;
      this.boxes[node * BOX + 3 + k] = most;
    }
  }

  private crossesAt(triangle: number, a: Vector3, b: Vector3): boolean {
    this.looked++;
    return crosses(this.soup, triangle * 9, a, b);
  }
}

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
  const { min, max } = nearIn(world, near);
  const [a, b, c] = CORNERS;
  for (let i = 0; i + 2 < corners; i += 3) {
    const p = index ? index.getX(i) : i, q = index ? index.getX(i + 1) : i + 1, s = index ? index.getX(i + 2) : i + 2;
    if (outside(position.getX(p), position.getX(q), position.getX(s), min.x, max.x)) continue;
    if (outside(position.getZ(p), position.getZ(q), position.getZ(s), min.z, max.z)) continue;
    if (outside(position.getY(p), position.getY(q), position.getY(s), min.y, max.y)) continue;
    a.fromBufferAttribute(position, p).applyMatrix4(world);
    b.fromBufferAttribute(position, q).applyMatrix4(world);
    c.fromBufferAttribute(position, s).applyMatrix4(world);
    if (Math.min(a.x, b.x, c.x) > x + r || Math.max(a.x, b.x, c.x) < x - r) continue;
    if (Math.min(a.z, b.z, c.z) > z + r || Math.max(a.z, b.z, c.z) < z - r) continue;
    if (Math.min(a.y, b.y, c.y) > y + r || Math.max(a.y, b.y, c.y) < y - r) continue;
    out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
}

/** A box round `near`, a little too large, as a mesh placed by `world` sees it: rules most triangles out before they are placed. */
function nearIn(world: Matrix4, near: Sphere): Box3 {
  if (world.determinant() === 0) return EVERYWHERE;
  return near.getBoundingBox(NEAR_BOX).expandByScalar(PAD).applyMatrix4(OWN.copy(world).invert());
}

const outside = (a: number, b: number, c: number, least: number, most: number): boolean =>
  (a < least && b < least && c < least) || (a > most && b > most && c > most);

const EVERYWHERE = new Box3(new Vector3(-Infinity, -Infinity, -Infinity), new Vector3(Infinity, Infinity, Infinity));
const NEAR_BOX = new Box3();
const OWN = new Matrix4();
const BOUNDS = new Sphere();
const CORNERS = [new Vector3(), new Vector3(), new Vector3()];

/**
 * Whether a line passes a box at a distance (separating axes: the three of the world, then across each of them and the
 * line). The line is given by the sum of its ends and the way from one to the other.
 */
function misses(boxes: Float32Array, i: number, sx: number, sy: number, sz: number, dx: number, dy: number, dz: number): boolean {
  const wide = boxes[i + 3] - boxes[i] + 2 * PAD, high = boxes[i + 4] - boxes[i + 1] + 2 * PAD, deep = boxes[i + 5] - boxes[i + 2] + 2 * PAD;
  const x = sx - boxes[i] - boxes[i + 3], y = sy - boxes[i + 1] - boxes[i + 4], z = sz - boxes[i + 2] - boxes[i + 5];
  const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
  return Math.abs(x) > wide + ax || Math.abs(y) > high + ay || Math.abs(z) > deep + az
    || Math.abs(y * dz - z * dy) > high * az + deep * ay
    || Math.abs(z * dx - x * dz) > wide * az + deep * ax
    || Math.abs(x * dy - y * dx) > wide * ay + high * ax;
}

/** Whether the segment a→b passes through triangle `i` of the soup, from either face (Möller–Trumbore). */
export function crosses(t: Float32Array, i: number, a: Vector3, b: Vector3): boolean {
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
