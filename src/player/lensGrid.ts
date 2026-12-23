// What the lens must not end up behind that has no collider: awnings, tent cloth, arches, balconies. Built once
// from whatever the world draws overhead, as a coarse grid of filled cells, so new scenery counts by itself.
// Cells live in blocks that exist only where something hangs, so the grid grows with the scenery, not the map.
import { Box3, type BufferGeometry, type InstancedMesh, type LOD, Matrix4, type Mesh, type Object3D, type Ray, Vector3 } from 'three';

/** Edge of a cell, m. */
const CELL = 0.3;
/** Only scenery between these heights matters: lower things never come between lens and chest, higher ones are out of the arm's reach. */
const LOW = 1.1;
const HIGH = 18;
const LAYERS = Math.ceil((HIGH - LOW) / CELL);
/** Surface a cell must hold to count (m²): ropes, lamps and flagpoles stay see-through. */
const MIN_AREA = 0.035;
/** Triangles bigger than this are sampled point by point, m². */
const LARGE = CELL * CELL * 0.5;
/** Triangles bigger than this are skipped when a collider already stands where they are (walls, roofs), m². */
const MASSIVE = 1.5;
/** Cells along a block's edge, and how many blocks fit across the key. */
const BLOCK = 16;
const SPAN = 4096;

interface Block {
  readonly filled: Uint8Array;
  /** Surface gathered so far in cells not yet filled, m². */
  readonly area: Float32Array;
  /** Which triangles pass through each cell (numbers into `corners`). */
  readonly triangles: Map<number, number[]>;
}

/** Whether a collider covers the point: the camera already stays clear of that. */
export type SolidTest = (x: number, y: number, z: number) => boolean;

export class LensGrid {
  private readonly blocks = new Map<number, Block>();
  /** Nine numbers for each triangle in the grid. */
  private readonly corners: number[] = [];

  private constructor(private readonly solid: SolidTest) {}

  /** The grid of everything drawn under `world` that `solid` does not already cover. */
  static of(world: Object3D, solid: SolidTest = () => false): LensGrid {
    const grid = new LensGrid(solid);
    world.updateMatrixWorld(true);
    grid.gather(world);
    grid.forgetAreas();
    return grid;
  }

  private gather(o: Object3D): void {
    // Distant scenery is drawn without shadows; the player never gets near it. Tree crowns make way for the lens by themselves.
    if ((o as Mesh).isMesh && o.receiveShadow && !thinsOut(o as Mesh)) {
      const { geometry } = o as Mesh;
      const copies = (o as InstancedMesh).isInstancedMesh ? (o as InstancedMesh).count : 0;
      if (!copies) this.addGeometry(geometry, o.matrixWorld);
      for (let i = 0; i < copies; i++) {
        (o as InstancedMesh).getMatrixAt(i, COPY);
        this.addGeometry(geometry, COPY.premultiply(o.matrixWorld));
      }
    }
    // Of something drawn in several degrees of detail, the one seen from close by.
    const parts = (o as LOD).isLOD ? [(o as LOD).levels[0].object] : o.children;
    for (const part of parts) this.gather(part);
  }

  addGeometry(geometry: BufferGeometry, matrix: Matrix4): void {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = BOUNDS.copy(geometry.boundingBox!).applyMatrix4(matrix);
    if (max.y < LOW || min.y > HIGH) return; // lawns and hedges: thousands of them
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    const p = new Float64Array(9);
    const m = matrix.elements;
    for (let i = 0; i + 2 < count; i += 3) {
      for (let v = 0; v < 3; v++) {
        const at = index ? index.getX(i + v) : i + v;
        const [x, y, z] = [position.getX(at), position.getY(at), position.getZ(at)];
        p[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
        p[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        p[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      if (Math.max(p[1], p[4], p[7]) < LOW || Math.min(p[1], p[4], p[7]) > HIGH) continue;
      this.addTriangle(p);
    }
  }

  /** True when the cell holding the point is filled. */
  filled(x: number, y: number, z: number): boolean {
    const j = Math.floor((y - LOW) / CELL);
    if (j < 0 || j >= LAYERS) return false;
    const i = Math.floor(x / CELL);
    const k = Math.floor(z / CELL);
    const block = this.blocks.get(blockKey(i, k));
    return block !== undefined && block.filled[cellIn(i, j, k)] === 1;
  }

  /**
   * Distance from `from` along unit `dir` to the first filled cell, or `max`. When `from` is itself inside something
   * (his head brushes an awning or the edge of an arch) that much is let through, up to `inside` metres.
   */
  hit(from: Vector3, dir: Vector3, max: number, inside = 0): number {
    let leaving = inside > 0;
    for (let d = 0; d < max; d += CELL * 0.5) {
      const filled = this.filled(from.x + dir.x * d, from.y + dir.y * d, from.z + dir.z * d);
      if (!filled) leaving = false;
      else if (!leaving || d > inside) return d;
    }
    return max;
  }

  /** Something drawn really crosses `ray` within `max`: the cells say where to look, their own triangles decide. */
  crosses(ray: Ray, max: number): boolean {
    const { origin: o, direction: d } = ray;
    let last: number[] | undefined;
    for (let t = 0; t < max; t += CELL * 0.35) {
      const found = this.trianglesAt(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (!found || found === last) continue;
      last = found;
      for (const n of found) {
        const c = this.corners;
        const i = n * 9;
        const at = ray.intersectTriangle(A.set(c[i], c[i + 1], c[i + 2]), B.set(c[i + 3], c[i + 4], c[i + 5]), C.set(c[i + 6], c[i + 7], c[i + 8]), false, AT);
        if (at && at.distanceTo(o) < max) return true;
      }
    }
    return false;
  }

  /** The triangles in the filled cell holding the point. */
  private trianglesAt(x: number, y: number, z: number): number[] | undefined {
    if (!this.filled(x, y, z)) return undefined;
    const [i, j, k] = [Math.floor(x / CELL), Math.floor((y - LOW) / CELL), Math.floor(z / CELL)];
    return this.blocks.get(blockKey(i, k))?.triangles.get(cellIn(i, j, k));
  }

  /** Fills the cells the triangle `p` (three corners in a row) passes through. */
  private addTriangle(p: Float64Array): void {
    const [ux, uy, uz] = [p[3] - p[0], p[4] - p[1], p[5] - p[2]];
    const [vx, vy, vz] = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const area = Math.hypot(nx, ny, nz) / 2;
    if (area > MASSIVE && this.covered(p)) return;
    for (const v of p) this.corners.push(v);
    if (area < LARGE) {
      this.addArea((p[0] + p[3] + p[6]) / 3, (p[1] + p[4] + p[7]) / 3, (p[2] + p[5] + p[8]) / 3, area);
      return;
    }
    const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
    const steps = Math.ceil(longest / (CELL * 0.7));
    const each = area / (((steps + 1) * (steps + 2)) / 2);
    for (let a = 0; a <= steps; a++) {
      for (let b = 0; b <= steps - a; b++) {
        const [s, t] = [a / steps, b / steps];
        this.addArea(p[0] + ux * s + vx * t, p[1] + uy * s + vy * t, p[2] + uz * s + vz * t, each);
      }
    }
  }

  /** A collider stands behind the whole triangle, not just behind its middle (an arch's panel beside its column). */
  private covered(p: Float64Array): boolean {
    return COVER_PROBES.every(([a, b, c]) => this.solid(
      p[0] * a + p[3] * b + p[6] * c, p[1] * a + p[4] * b + p[7] * c, p[2] * a + p[5] * b + p[8] * c,
    ));
  }

  private addArea(x: number, y: number, z: number, area: number): void {
    const j = Math.floor((y - LOW) / CELL);
    if (j < 0 || j >= LAYERS) return;
    const i = Math.floor(x / CELL);
    const k = Math.floor(z / CELL);
    const key = blockKey(i, k);
    let block = this.blocks.get(key);
    if (!block) {
      const size = BLOCK * BLOCK * LAYERS;
      this.blocks.set(key, (block = { filled: new Uint8Array(size), area: new Float32Array(size), triangles: new Map() }));
    }
    const cell = cellIn(i, j, k);
    block.area[cell] += area;
    const triangle = this.corners.length / 9 - 1;
    const here = block.triangles.get(cell);
    if (!here) block.triangles.set(cell, [triangle]);
    else if (here[here.length - 1] !== triangle) here.push(triangle);
    if (block.area[cell] >= MIN_AREA) block.filled[cell] = 1;
  }

  /** The area tallies are only needed while building. */
  private forgetAreas(): void {
    for (const [key, { filled, triangles }] of this.blocks) {
      for (const cell of triangles.keys()) if (!filled[cell]) triangles.delete(cell);
      if (triangles.size) this.blocks.set(key, { filled, area: NO_AREA, triangles });
      else this.blocks.delete(key);
    }
  }
}

/** Points of a triangle (as weights of its corners) that must all be covered: near each corner, and the middle. */
const COVER_PROBES = [[0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [1 / 3, 1 / 3, 1 / 3]] as const;
const NO_AREA = new Float32Array(0);
/** Drawn so that it thins out between the lens and the player (tree crowns). */
function thinsOut({ material }: Mesh): boolean {
  return [material].flat().some((m) => m.userData.thinsOut === true);
}

const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const AT = new Vector3();
const COPY = new Matrix4();
const BOUNDS = new Box3();

function blockKey(i: number, k: number): number {
  return (Math.floor(i / BLOCK) + SPAN / 2) * SPAN + Math.floor(k / BLOCK) + SPAN / 2;
}

function cellIn(i: number, j: number, k: number): number {
  return (j * BLOCK + (k & (BLOCK - 1))) * BLOCK + (i & (BLOCK - 1));
}
