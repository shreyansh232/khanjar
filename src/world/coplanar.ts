// Finds faces that fight for the same pixels: two pieces of the drawn world lying in one plane, facing the same way and
// overlapping, in different materials or tints. The card picks one or the other block by block, and it flickers as
// the lens moves. Used by the world's tests only; what is buried out of sight is told by solids.ts. The town has millions
// of triangles, so they are looked at one square of ground at a time (noted.ts), and as plain numbers.
import { Vector3, type Box3, type BufferAttribute, type BufferGeometry } from 'three';
import { meets, type Square } from './noted';

/** Planes this close are one plane to the depth buffer a few metres away, m. */
const SAME_PLANE = 0.001;
/** Tints nearer than this cannot be told apart. */
const SAME_TINT = 0.03;
/** How far in front of a face a solid has to reach for the face to be buried in it, m. */
const PROBE = 0.004;
/** Twice the area of a triangle not worth the name, m². */
const NOTHING = 2e-4;
/** Room for this many faces to begin with. */
const ROOM = 1 << 15;

/** The two axes a face is laid flat along, and the one it mostly looks along. */
type Axes = readonly [number, number, number];
/** A convex outline, counter-clockwise: x, y, x, y… */
type Outline = readonly number[];

/** The faces over one square of ground. Its lists are used again for the next square. */
export class Faces {
  count = 0;
  private square: Square = { x: 0, z: 0, side: 0 };
  /** Of each face its three corners, and the vertex colour at each: nine numbers. */
  corners = new Float32Array(9 * ROOM);
  tints = new Float32Array(9 * ROOM);
  /** Where each face looks, and how far along that way its plane lies. */
  normals = new Float64Array(3 * ROOM);
  offsets = new Float64Array(ROOM);
  /** What paints it, as a place in `names`. */
  paints = new Uint16Array(ROOM);
  readonly names: string[] = [];

  /** Forgets the last square and starts on the next. */
  start(square: Square): void {
    this.square = square;
    this.count = 0;
  }

  /** Takes the triangles of a shape standing in the world that reach over the square. */
  add(shape: BufferGeometry, paint: string): void {
    const position = shape.getAttribute('position') as BufferAttribute;
    const colour = shape.getAttribute('color') as BufferAttribute | undefined;
    const { index } = shape;
    if (!shape.boundingBox) shape.computeBoundingBox();
    if (!meets(shape.boundingBox as Box3, this.square)) return;
    if (!this.names.includes(paint)) this.names.push(paint);
    const name = this.names.indexOf(paint);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      if (this.count === this.paints.length) this.grow();
      const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const at = this.count * 9;
      ids.forEach((id, k) => copy(position, id, this.corners, at + k * 3));
      if (!this.reaches(this.count) || !this.level(this.count)) continue;
      ids.forEach((id, k) => (colour ? copy(colour, id, this.tints, at + k * 3) : this.tints.fill(1, at + k * 3, at + k * 3 + 3)));
      this.paints[this.count++] = name;
    }
  }

  /** From where to where a face reaches along an axis, as far as that is over the square. */
  span(face: number, axis: number): readonly [number, number] {
    const at = face * 9 + axis;
    const [p, q, r] = [this.corners[at], this.corners[at + 3], this.corners[at + 6]];
    const [low, high] = [Math.min(p, q, r), Math.max(p, q, r)];
    if (axis === 1) return [low, high];
    const from = axis === 0 ? this.square.x : this.square.z;
    return [Math.max(low, from), Math.min(high, from + this.square.side)];
  }

  /** Whether two faces look the same all over, so that nobody can tell which of them is drawn. */
  alike(a: number, b: number): boolean {
    if (this.paints[a] !== this.paints[b]) return false;
    for (let i = a * 9; i < a * 9 + 9; i += 3) {
      for (let k = b * 9; k < b * 9 + 9; k += 3) {
        if (Math.hypot(this.tints[i] - this.tints[k], this.tints[i + 1] - this.tints[k + 1], this.tints[i + 2] - this.tints[k + 2]) >= SAME_TINT) return false;
      }
    }
    return true;
  }

  normal(face: number): Vector3 {
    return new Vector3().fromArray(this.normals, face * 3);
  }

  /** The face laid flat along two axes. */
  outline(face: number, axes: Axes): Outline {
    const flat = this.flat(face, axes);
    return turn(flat, 0, 2, flat[4], flat[5]) < 0 ? [4, 5, 2, 3, 0, 1].map((k) => flat[k]) : flat;
  }

  /** The point of the face over x, y of its outline, and its tint there. */
  lift(face: number, axes: Axes, x: number, y: number): { at: Vector3; tint: Vector3 } {
    const flat = this.flat(face, axes);
    const whole = turn(flat, 0, 2, flat[4], flat[5]);
    const shares = [turn(flat, 2, 4, x, y) / whole, turn(flat, 4, 0, x, y) / whole, turn(flat, 0, 2, x, y) / whole];
    const blend = (list: Float32Array): Vector3 => new Vector3().fromArray([0, 1, 2].map((k) => shares.reduce((sum, share, i) => sum + share * list[face * 9 + i * 3 + k], 0)));
    return { at: blend(this.corners), tint: blend(this.tints) };
  }

  private reaches(face: number): boolean {
    return [0, 2].every((axis) => {
      const [low, high] = this.span(face, axis);
      return low <= high;
    });
  }

  private flat(face: number, [u, v]: Axes): number[] {
    return [0, 3, 6].flatMap((k) => [this.corners[face * 9 + k + u], this.corners[face * 9 + k + v]]);
  }

  /** Works out the plane of a face; false if it has no area worth the name. */
  private level(face: number): boolean {
    const [c, p] = [face * 9, this.corners];
    const [ax, ay, az] = [p[c + 3] - p[c], p[c + 4] - p[c + 1], p[c + 5] - p[c + 2]];
    const [bx, by, bz] = [p[c + 6] - p[c], p[c + 7] - p[c + 1], p[c + 8] - p[c + 2]];
    const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const length = Math.hypot(x, y, z);
    if (length < NOTHING) return false;
    this.normals.set([x / length, y / length, z / length], face * 3);
    this.offsets[face] = (x * p[c] + y * p[c + 1] + z * p[c + 2]) / length;
    return true;
  }

  private grow(): void {
    this.corners = larger(this.corners);
    this.tints = larger(this.tints);
    this.normals = larger(this.normals);
    this.offsets = larger(this.offsets);
    this.paints = larger(this.paints);
  }
}

function larger<T extends Float32Array | Float64Array | Uint16Array>(list: T): T {
  const longer = new (list.constructor as new (length: number) => T)(list.length * 2);
  longer.set(list);
  return longer;
}

/** One by one, since colours may be stored as half floats. */
function copy(from: BufferAttribute, id: number, to: Float32Array, at: number): void {
  to[at] = from.getX(id);
  to[at + 1] = from.getY(id);
  to[at + 2] = from.getZ(id);
}

/** Twice the area from the edge between corners `i` and `j` of an outline to x, y; negative to its right. */
const turn = (o: Outline, i: number, j: number, x: number, y: number): number => (o[j] - o[i]) * (y - o[i + 1]) - (o[j + 1] - o[i + 1]) * (x - o[i]);

/** The part of outline `a` inside the triangle `b`. */
function overlap(a: Outline, b: Outline): Outline {
  let shape = a;
  for (let e = 0; e < 6 && shape.length; e += 2) {
    const out: number[] = [];
    for (let i = 0; i < shape.length; i += 2) {
      const next = (i + 2) % shape.length;
      const [ds, dt] = [i, next].map((k) => turn(b, e, (e + 2) % 6, shape[k], shape[k + 1]));
      if (ds >= 0) out.push(shape[i], shape[i + 1]);
      if (ds >= 0 !== dt >= 0) out.push(...[0, 1].map((k) => shape[i + k] + ((shape[next + k] - shape[i + k]) * ds) / (ds - dt)));
    }
    shape = out;
  }
  return shape;
}

/** Area and middle of an outline. */
function measure(shape: Outline): { area: number; x: number; y: number } {
  let [area, x, y] = [0, 0, 0];
  for (let i = 2; i + 2 < shape.length; i += 2) {
    const part = turn(shape, 0, i, shape[i + 2], shape[i + 3]) / 2;
    area += part;
    x += ((shape[0] + shape[i] + shape[i + 2]) * part) / 3;
    y += ((shape[1] + shape[i + 1] + shape[i + 3]) * part) / 3;
  }
  return { area, x: x / area, y: y / area };
}

/** Faces by the way they look, each group sorted by how far along that way its plane lies. */
function planes({ count, normals, offsets }: Faces): number[][] {
  const ways = new Map<number, number[]>();
  const step = (n: number): number => Math.round(n * 500) + 500;
  for (let face = 0; face < count; face++) {
    const key = (step(normals[face * 3]) * 1001 + step(normals[face * 3 + 1])) * 1001 + step(normals[face * 3 + 2]);
    const list = ways.get(key);
    if (list) list.push(face);
    else ways.set(key, [face]);
  }
  return [...ways.values()].map((list) => list.sort((a, b) => offsets[a] - offsets[b]));
}

function axesOf(n: Vector3): Axes {
  const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  return y >= x && y >= z ? [0, 2, 1] : x >= z ? [2, 1, 0] : [0, 1, 2];
}

/** Calls `meet` with each two faces in one plane whose bounds overlap above the square, found through a 1 m grid laid over the planes. */
function neighbours(faces: Faces, plane: readonly number[], [u, v]: Axes, meet: (a: number, b: number) => void): void {
  const cells = new Map<number, number[]>();
  for (const face of plane) {
    const [[x0, x1], [y0, y1]] = [faces.span(face, u), faces.span(face, v)];
    for (let x = Math.floor(x0); x <= x1; x++) {
      for (let y = Math.floor(y0); y <= y1; y++) {
        const cell = cells.get(x * 65_536 + y) ?? [];
        cells.set(x * 65_536 + y, cell);
        for (let k = cell.length - 1; k >= 0 && faces.offsets[face] - faces.offsets[cell[k]] <= SAME_PLANE; k--) {
          const [[left, right], [low, high]] = [faces.span(cell[k], u), faces.span(cell[k], v)];
          const [cornerX, cornerY] = [Math.max(x0, left), Math.max(y0, low)];
          // Two faces may share several cells: they meet in the one that holds the first corner of what they share.
          if (Math.floor(cornerX) === x && Math.floor(cornerY) === y && cornerX < Math.min(x1, right) && cornerY < Math.min(y1, high)) meet(cell[k], face);
        }
        cell.push(face);
      }
    }
  }
}

export interface Clash {
  readonly at: Vector3;
  readonly normal: Vector3;
  /** Overlap, m². */
  readonly area: number;
  readonly paints: readonly [string, string];
}

/** Every visible overlap of two differently painted faces. A face is out of sight where the point before it is `solid`, or if it lies on the earth looking down. */
export function clashes(faces: Faces, solid: (point: Vector3) => boolean): Clash[] {
  const found: Clash[] = [];
  const buried = (at: Vector3, normal: Vector3): boolean => (normal.y < -0.5 && at.y < 0.02) || solid(at.clone().addScaledVector(normal, PROBE));
  for (const plane of planes(faces)) {
    const axes = axesOf(faces.normal(plane[0]));
    neighbours(faces, plane, axes, (a, b) => {
      if (faces.alike(a, b)) return;
      const { area, x, y } = measure(overlap(faces.outline(a, axes), faces.outline(b, axes)));
      if (area < 1e-5) return;
      const both = [a, b].map((face) => ({ ...faces.lift(face, axes, x, y), name: faces.names[faces.paints[face]] }));
      if (both[0].name === both[1].name && both[0].tint.distanceTo(both[1].tint) < SAME_TINT) return;
      const normal = faces.normal(a);
      if (buried(both[0].at, normal)) return;
      const paints = both.map(({ name, tint }) => `${name} ${tint.toArray().map((n) => Math.round(Math.min(1, n) * 99)).join('.')}`).sort();
      found.push({ at: both[0].at, normal, area: area / Math.abs(normal.getComponent(axes[2])), paints: paints as [string, string] });
    });
  }
  return found;
}

/** Clashes gathered by what meets what, which way, and which 4 m square: one line each, largest first. */
export function places(found: readonly Clash[]): Clash[] {
  const gathered = new Map<string, Clash>();
  for (const clash of found) {
    const key = [clash.paints, clash.normal.toArray().map(Math.round), clash.at.toArray().map((n) => Math.floor(n / 4))].join('|');
    gathered.set(key, { ...clash, area: (gathered.get(key)?.area ?? 0) + clash.area });
  }
  return [...gathered.values()].sort((a, b) => b.area - a.area);
}
