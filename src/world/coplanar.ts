// Finds faces that fight for the same pixels: two pieces of the drawn world lying in one plane, facing the same way and
// overlapping, in different materials or tints. The card picks one or the other block by block, and it flickers as
// the lens moves. Used by the world's tests only; what is buried out of sight is told by solids.ts.
import { Mesh, Vector2, Vector3, type BufferAttribute, type Object3D } from 'three';

/** Planes this close are one plane to the depth buffer a few metres away, m. */
const SAME_PLANE = 0.001;
/** Tints nearer than this cannot be told apart. */
const SAME_TINT = 0.03;
/** How far in front of a face a solid has to reach for the face to be buried in it, m. */
const PROBE = 0.004;

interface Face {
  readonly corners: readonly Vector3[];
  readonly tints: readonly Vector3[];
  readonly normal: Vector3;
  readonly offset: number;
  readonly paint: string;
  /** The corners laid flat along the axis the face mostly looks, counter-clockwise. */
  readonly flat: readonly Vector2[];
}

export interface Clash {
  readonly at: Vector3;
  readonly normal: Vector3;
  /** Overlap, m². */
  readonly area: number;
  readonly paints: readonly [string, string];
}

const axesOf = (n: Vector3): [number, number, number] => {
  const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  return y >= x && y >= z ? [0, 2, 1] : x >= z ? [2, 1, 0] : [0, 1, 2];
};

const turn = (a: Vector2, b: Vector2, p: Vector2): number => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Every triangle drawn under `root`, with what paints it: the material's name and the vertex colours. */
export function facesOf(root: Object3D): Face[] {
  root.updateMatrixWorld(true);
  const faces: Face[] = [];
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const position = object.geometry.getAttribute('position') as BufferAttribute;
    const colour = object.geometry.getAttribute('color') as BufferAttribute | undefined;
    const index = object.geometry.index;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    if (!material.depthWrite) return; // a see-through film over a surface, blended and never fighting it
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const corners = ids.map((id) => new Vector3().fromBufferAttribute(position, id).applyMatrix4(object.matrixWorld));
      const normal = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0]));
      if (normal.length() < 2e-4) continue; // no area worth the name
      normal.normalize();
      const [u, v] = axesOf(normal);
      const flat = corners.map((c) => new Vector2(c.getComponent(u), c.getComponent(v)));
      if (turn(flat[0], flat[1], flat[2]) < 0) flat.reverse();
      const tints = ids.map((id) => (colour ? new Vector3().fromBufferAttribute(colour, id) : new Vector3(1, 1, 1)));
      faces.push({ corners, tints, normal, offset: normal.dot(corners[0]), paint: material.name, flat });
    }
  });
  return faces;
}

/** The part of triangle `a` inside triangle `b`, both counter-clockwise. */
function overlap(a: readonly Vector2[], b: readonly Vector2[]): Vector2[] {
  let shape = [...a];
  for (let e = 0; e < 3 && shape.length; e++) {
    const [p, q] = [b[e], b[(e + 1) % 3]];
    const out: Vector2[] = [];
    shape.forEach((s, i) => {
      const t = shape[(i + 1) % shape.length];
      const [ds, dt] = [turn(p, q, s), turn(p, q, t)];
      if (ds >= 0) out.push(s);
      if (ds >= 0 !== dt >= 0) out.push(s.clone().lerp(t, ds / (ds - dt)));
    });
    shape = out;
  }
  return shape;
}

/** Area and middle of a convex shape. */
function measure(shape: readonly Vector2[]): { area: number; middle: Vector2 } {
  let area = 0;
  const middle = new Vector2();
  for (let i = 1; i + 1 < shape.length; i++) {
    const part = turn(shape[0], shape[i], shape[i + 1]) / 2;
    area += part;
    middle.addScaledVector(shape[0].clone().add(shape[i]).add(shape[i + 1]), part / 3);
  }
  return { area, middle: area > 0 ? middle.divideScalar(area) : middle };
}

/** The point of the face's plane over `flat`, and the face's tint there. */
function lift(face: Face, flat: Vector2): { at: Vector3; tint: Vector3 } {
  const [u, v, w] = axesOf(face.normal);
  const at = new Vector3();
  at.setComponent(u, flat.x).setComponent(v, flat.y);
  at.setComponent(w, (face.offset - face.normal.getComponent(u) * flat.x - face.normal.getComponent(v) * flat.y) / face.normal.getComponent(w));
  const weight = new Vector3();
  const [a, b, c] = face.corners;
  const [ab, ac, ap] = [b.clone().sub(a), c.clone().sub(a), at.clone().sub(a)];
  const d = ab.dot(ab) * ac.dot(ac) - ab.dot(ac) ** 2;
  weight.y = (ac.dot(ac) * ap.dot(ab) - ab.dot(ac) * ap.dot(ac)) / d;
  weight.z = (ab.dot(ab) * ap.dot(ac) - ab.dot(ac) * ap.dot(ab)) / d;
  weight.x = 1 - weight.y - weight.z;
  const tint = new Vector3();
  face.tints.forEach((t, i) => tint.addScaledVector(t, weight.getComponent(i)));
  return { at, tint };
}

/** Faces by the way they look, each group sorted by how far along that way its plane lies. */
function planes(faces: readonly Face[]): Face[][] {
  const ways = new Map<string, Face[]>();
  for (const face of faces) {
    const key = face.normal.toArray().map((n) => Math.round(n * 500)).join(',');
    const list = ways.get(key);
    if (list) list.push(face);
    else ways.set(key, [face]);
  }
  return [...ways.values()].map((list) => list.sort((a, b) => a.offset - b.offset));
}

/** Pairs of faces in one plane whose bounds meet, found through a 1 m grid laid over each plane. */
function* neighbours(plane: readonly Face[]): Generator<[Face, Face]> {
  const cells = new Map<string, number[]>();
  const seen = new Set<number>();
  for (const [i, face] of plane.entries()) {
    const xs = face.flat.map((p) => p.x);
    const ys = face.flat.map((p) => p.y);
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
        const cell = cells.get(`${x},${y}`) ?? [];
        cells.set(`${x},${y}`, cell);
        for (let k = cell.length - 1; k >= 0 && face.offset - plane[cell[k]].offset <= SAME_PLANE; k--) {
          const pair = cell[k] * plane.length + i;
          if (!seen.has(pair)) yield [plane[cell[k]], face];
          seen.add(pair);
        }
        cell.push(i);
      }
    }
  }
}

/** Every visible overlap of two differently painted faces. A face is out of sight where the point before it is `solid`, or if it lies on the earth looking down. */
export function clashes(faces: readonly Face[], solid: (point: Vector3) => boolean): Clash[] {
  const found: Clash[] = [];
  const buried = (at: Vector3, normal: Vector3): boolean => (normal.y < -0.5 && at.y < 0.02) || solid(at.clone().addScaledVector(normal, PROBE));
  for (const plane of planes(faces)) {
    for (const [a, b] of neighbours(plane)) {
      const shape = overlap(a.flat, b.flat);
      if (shape.length < 3) continue;
      const { area, middle } = measure(shape);
      if (area < 1e-5) continue;
      const [first, second] = [lift(a, middle), lift(b, middle)];
      if (a.paint === b.paint && first.tint.distanceTo(second.tint) < SAME_TINT) continue;
      if (buried(first.at, a.normal)) continue;
      const [, , w] = axesOf(a.normal);
      const paints = [first, second].map(({ tint }, i) => `${[a, b][i].paint} ${tint.toArray().map((n) => Math.round(Math.min(1, n) * 99)).join('.')}`);
      found.push({ at: first.at, normal: a.normal, area: area / Math.abs(a.normal.getComponent(w)), paints: paints.sort() as [string, string] });
    }
  }
  return found;
}

export interface Place {
  readonly at: Vector3;
  readonly normal: Vector3;
  readonly area: number;
  readonly paints: readonly [string, string];
}

/** Clashes gathered by what meets what, which way, and which 4 m square: one line each, largest first. */
export function places(found: readonly Clash[]): Place[] {
  const gathered = new Map<string, Place>();
  for (const clash of found) {
    const key = [clash.paints, clash.normal.toArray().map(Math.round), clash.at.toArray().map((n) => Math.floor(n / 4))].join('|');
    gathered.set(key, { ...clash, area: (gathered.get(key)?.area ?? 0) + clash.area });
  }
  return [...gathered.values()].sort((a, b) => b.area - a.area);
}
