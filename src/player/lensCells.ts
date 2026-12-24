// The cells that drawn scenery fills, for the lens to stay out of: a coarse grid in blocks that exist only where something
// hangs. Plain numbers and no three.js, which would make the worker that fills it forty times as big (lens.worker.ts).
import type { Collider } from '../core/collision';

/** Edge of a cell, m. */
export const CELL = 0.3;
/** Only scenery between these heights matters: lower things never come between lens and chest, higher ones are out of the arm's reach. */
export const LOW = 1.1;
export const HIGH = 18;
const LAYERS = Math.ceil((HIGH - LOW) / CELL);
/** Surface a cell must hold to count (m²): ropes, lamps and flagpoles stay see-through. */
const MIN_AREA = 0.035;
/** A cell's surface is counted in whole numbers; this many make `MIN_AREA`, and no more are counted. */
const FULL = 65535;
/** Triangles bigger than this are sampled point by point, m². */
const LARGE = CELL * CELL * 0.5;
/** Sampling a triangle of more steps than this along its edge takes long: big ones, and long thin strips. */
const LONG = 12;
/** Triangles bigger than this are skipped when a collider already stands where they are (walls, roofs), m². */
const MASSIVE = 1.5;
/** Cells along each edge of a block and in all of it, how many blocks stand on one another, and how many fit across the key. */
const BLOCK = 4;
const CELLS = BLOCK ** 3;
const STOREYS = Math.ceil(LAYERS / BLOCK);
const SPAN = 4096;
/** Points of a triangle (as weights of its corners) that must all be covered: near each corner, and the middle. */
const COVER_PROBES = [[0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [1 / 3, 1 / 3, 1 / 3]] as const;

/** Cells, or entries of `Chains`, kept in one array, as a power of two: growing copies nothing, which would hold up a frame. */
const CHUNK_BITS = 14;
const CHUNK_MASK = (1 << CHUNK_BITS) - 1;

/** Whether a collider covers the point: the camera already stays clear of that. */
export type SolidTest = (x: number, y: number, z: number) => boolean;

/** A drawn surface this close to a collider is that collider's own face, m. */
const FACE_SLACK = 0.35;

/** True beside or inside a collider; `near` finds those around a place. */
export function besideColliders(near: (x: number, z: number, radius: number) => readonly Collider[]): SolidTest {
  const off = (v: number, lo: number, hi: number): number => Math.max(lo - v, 0, v - hi);
  return (x, y, z) => near(x, z, FACE_SLACK).some(({ box: { min, max } }) =>
    Math.hypot(off(x, min.x, max.x), off(y, min.y, max.y), off(z, min.z, max.z)) < FACE_SLACK);
}

/** What some triangles add to the cells, block by block and, within a block, cell by cell. */
export interface Patch {
  readonly blocks: Float64Array<ArrayBuffer>;
  /** How many cells of each block follow. */
  readonly cellsIn: Uint16Array<ArrayBuffer>;
  readonly cells: Uint16Array<ArrayBuffer>;
  readonly surface: Uint16Array<ArrayBuffer>;
  /** How many triangles pass through each cell, and which. */
  readonly trianglesIn: Uint32Array<ArrayBuffer>;
  readonly triangles: Int32Array<ArrayBuffer>;
}

/** How much of a patch has been entered: blocks, cells and triangles. */
export interface Progress { block: number; cell: number; triangle: number }

/** Which triangles pass through which cell: chains of entries, each naming a triangle and the entry before it. */
class Chains {
  /** Two numbers an entry. */
  private readonly chunks: Int32Array[] = [];
  private entries = 1;

  /** Adds `triangle` to the chain ending at `last`; returns its new end. */
  add(triangle: number, last: number): number {
    if (last && this.triangle(last) === triangle) return last;
    const entry = this.entries++;
    const chunk = this.chunks[entry >> CHUNK_BITS] ??= new Int32Array(2 << CHUNK_BITS);
    const at = (entry & CHUNK_MASK) * 2;
    chunk[at] = triangle;
    chunk[at + 1] = last;
    return entry;
  }

  /** No chain holds more than all of them together. */
  get count(): number { return this.entries - 1; }
  triangle(entry: number): number { return this.chunks[entry >> CHUNK_BITS][(entry & CHUNK_MASK) * 2]; }
  before(entry: number): number { return this.chunks[entry >> CHUNK_BITS][(entry & CHUNK_MASK) * 2 + 1]; }
}

export class LensCells {
  readonly chains = new Chains();
  /** The number of each block's first cell. */
  private readonly blocks = new Map<number, number>();
  /** Surface in each cell, up to `FULL`, and the last entry of its chain of triangles, or 0. */
  private readonly surface: Uint16Array[] = [];
  private readonly last: Int32Array[] = [];

  constructor(private readonly solid: SolidTest = () => false) {}

  /** About how much memory it takes. */
  get bytes(): number {
    return this.surface.length * (6 << CHUNK_BITS) + this.chains.count * 8;
  }

  /** End of the chain of triangles in the filled cell holding the point; 0 when it is not filled. */
  chainAt(x: number, y: number, z: number): number {
    const j = Math.floor((y - LOW) / CELL);
    if (j < 0 || j >= LAYERS) return 0;
    const i = Math.floor(x / CELL);
    const k = Math.floor(z / CELL);
    const block = this.blocks.get(blockKey(i, j, k));
    if (block === undefined) return 0;
    const cell = block + cellIn(i, j, k);
    return this.surface[cell >> CHUNK_BITS][cell & CHUNK_MASK] === FULL ? this.last[cell >> CHUNK_BITS][cell & CHUNK_MASK] : 0;
  }

  /** Fills the cells the triangle `p` (three corners in a row) passes through; true when it was one that takes long. */
  addTriangle(p: Float64Array, triangle: number): boolean {
    if (Math.max(p[1], p[4], p[7]) < LOW || Math.min(p[1], p[4], p[7]) > HIGH) return false;
    const ux = p[3] - p[0];
    const uy = p[4] - p[1];
    const uz = p[5] - p[2];
    const vx = p[6] - p[0];
    const vy = p[7] - p[1];
    const vz = p[8] - p[2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (area > MASSIVE && this.covered(p)) return true;
    if (area < LARGE) {
      this.addArea((p[0] + p[3] + p[6]) / 3, (p[1] + p[4] + p[7]) / 3, (p[2] + p[5] + p[8]) / 3, area, triangle);
      return false;
    }
    const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
    const steps = Math.ceil(longest / (CELL * 0.7));
    const each = area / (((steps + 1) * (steps + 2)) / 2);
    for (let a = 0; a <= steps; a++) {
      for (let b = 0; b <= steps - a; b++) {
        const s = a / steps;
        const t = b / steps;
        this.addArea(p[0] + ux * s + vx * t, p[1] + uy * s + vy * t, p[2] + uz * s + vz * t, each, triangle);
      }
    }
    return steps > LONG;
  }

  /** All that is in the cells, to be entered into another grid. */
  asPatch(): Patch {
    const cellsIn = new Uint16Array(this.blocks.size);
    const cells = new Uint16Array(this.blocks.size * CELLS);
    const surface = new Uint16Array(cells.length);
    const trianglesIn = new Uint32Array(cells.length);
    const triangles = new Int32Array(this.chains.count);
    let [block, cell, triangle] = [0, 0, 0];
    for (const start of this.blocks.values()) {
      const [surfaces, lasts, at] = [this.surface[start >> CHUNK_BITS], this.last[start >> CHUNK_BITS], start & CHUNK_MASK];
      for (let i = 0; i < CELLS; i++) {
        const end = lasts[at + i];
        if (!end) continue;
        const first = triangle;
        for (let entry = end; entry; entry = this.chains.before(entry)) triangles[triangle++] = this.chains.triangle(entry);
        cells[cell] = i;
        surface[cell] = surfaces[at + i];
        trianglesIn[cell++] = triangle - first;
        cellsIn[block]++;
      }
      block++;
    }
    return {
      blocks: Float64Array.from(this.blocks.keys()), cellsIn, cells: cells.slice(0, cell), surface: surface.slice(0, cell),
      trianglesIn: trianglesIn.slice(0, cell), triangles,
    };
  }

  /** Enters the next block of a patch; false when there is none left. `done` says how far it has come, and is moved on. */
  enter(patch: Patch, done: Progress): boolean {
    if (done.block >= patch.blocks.length) return false;
    const start = this.blockAt(patch.blocks[done.block]);
    const [surface, last, at] = [this.surface[start >> CHUNK_BITS], this.last[start >> CHUNK_BITS], start & CHUNK_MASK];
    const end = done.cell + patch.cellsIn[done.block++];
    for (; done.cell < end; done.cell++) {
      const cell = at + patch.cells[done.cell];
      surface[cell] = Math.min(FULL, surface[cell] + patch.surface[done.cell]);
      const stop = done.triangle + patch.trianglesIn[done.cell];
      while (done.triangle < stop) last[cell] = this.chains.add(patch.triangles[done.triangle++], last[cell]);
    }
    return done.block < patch.blocks.length;
  }

  /** A collider stands behind the whole triangle, not just behind its middle (an arch's panel beside its column). */
  private covered(p: Float64Array): boolean {
    return COVER_PROBES.every(([a, b, c]) => this.solid(
      p[0] * a + p[3] * b + p[6] * c, p[1] * a + p[4] * b + p[7] * c, p[2] * a + p[5] * b + p[8] * c,
    ));
  }

  private addArea(x: number, y: number, z: number, area: number, triangle: number): void {
    const j = Math.floor((y - LOW) / CELL);
    if (j < 0 || j >= LAYERS) return;
    const i = Math.floor(x / CELL);
    const k = Math.floor(z / CELL);
    const cell = this.blockAt(blockKey(i, j, k)) + cellIn(i, j, k);
    const [surface, last, at] = [this.surface[cell >> CHUNK_BITS], this.last[cell >> CHUNK_BITS], cell & CHUNK_MASK];
    surface[at] = Math.min(FULL, surface[at] + Math.ceil((area / MIN_AREA) * FULL));
    last[at] = this.chains.add(triangle, last[at]);
  }

  /** The number of the block's first cell; a block that did not exist does afterwards. */
  private blockAt(key: number): number {
    const found = this.blocks.get(key);
    if (found !== undefined) return found;
    const start = this.blocks.size * CELLS;
    if (start % (1 << CHUNK_BITS) === 0) {
      this.surface.push(new Uint16Array(1 << CHUNK_BITS));
      this.last.push(new Int32Array(1 << CHUNK_BITS));
    }
    this.blocks.set(key, start);
    return start;
  }
}

function blockKey(i: number, j: number, k: number): number {
  return ((Math.floor(i / BLOCK) + SPAN / 2) * SPAN + Math.floor(k / BLOCK) + SPAN / 2) * STOREYS + Math.floor(j / BLOCK);
}

function cellIn(i: number, j: number, k: number): number {
  return ((j & (BLOCK - 1)) * BLOCK + (k & (BLOCK - 1))) * BLOCK + (i & (BLOCK - 1));
}
