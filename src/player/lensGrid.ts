// What the lens must not end up behind that has no collider: awnings, tent cloth, arches, balconies, boughs. A coarse
// grid of filled cells, read from whatever the world draws overhead, so new scenery counts by itself.
// Reading it all takes a second or more, so it is read a little each frame, what stands round the player first; until
// a piece is read the lens has only the colliders to go by. Blocks of cells exist only where something hangs.
import { type Object3D, type Ray, type Scene, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { type Piece, piecesOf, readCorners } from './scenery';

/** Edge of a cell, m. */
const CELL = 0.3;
/** Only scenery between these heights matters: lower things never come between lens and chest, higher ones are out of the arm's reach. */
const LOW = 1.1;
const HIGH = 18;
const LAYERS = Math.ceil((HIGH - LOW) / CELL);
/** Surface a cell must hold to count (m²): ropes, lamps and flagpoles stay see-through. */
const MIN_AREA = 0.035;
/** A cell's surface is counted in whole numbers; this many make `MIN_AREA`, and no more are counted. */
const FULL = 65535;
/** Triangles bigger than this are sampled point by point, m². */
const LARGE = CELL * CELL * 0.5;
/** Triangles bigger than this are skipped when a collider already stands where they are (walls, roofs), m². */
const MASSIVE = 1.5;
/** Cells along each edge of a block, how many blocks stand on one another, and how many fit across the key. */
const BLOCK = 8;
const STOREYS = Math.ceil(LAYERS / BLOCK);
const SPAN = 4096;
/** Pieces are read once he is this near them, m; those nearer than `NEAR` the lens may need at once. */
const REACH = 30;
const NEAR = 8;
/** Share of each frame's time that reading may take: for what is near, and for what is only ahead. The clock is asked every so many triangles. */
const SHARE = { near: 0.25, ahead: 0.1 } as const;
const BETWEEN_LOOKS = 32;

/** Whether a collider covers the point: the camera already stays clear of that. */
export type SolidTest = (x: number, y: number, z: number) => boolean;

interface Block {
  /** Surface in each cell, up to `FULL`. */
  readonly surface: Uint16Array;
  /** The last entry of each cell's chain of triangles in `Chains`, or 0. */
  readonly last: Int32Array;
}

/** Which triangles pass through which cell: chains of entries, each naming a triangle and the entry before it. */
class Chains {
  private entries = new Int32Array(1 << 14);
  private count = 1;

  /** Adds `triangle` to the chain ending at `last`; returns its new end. */
  add(triangle: number, last: number): number {
    if (last && this.entries[last * 2] === triangle) return last;
    if ((this.count + 1) * 2 > this.entries.length) {
      const longer = new Int32Array(this.entries.length * 2);
      longer.set(this.entries);
      this.entries = longer;
    }
    this.entries[this.count * 2] = triangle;
    this.entries[this.count * 2 + 1] = last;
    return this.count++;
  }

  triangle(entry: number): number { return this.entries[entry * 2]; }
  before(entry: number): number { return this.entries[entry * 2 + 1]; }
}

export class LensGrid {
  private readonly blocks = new Map<number, Block>();
  private readonly chains = new Chains();
  private readonly pieces: readonly Piece[];
  private readonly unread: Piece[];

  /** The grid of everything drawn under `world` that `solid` does not already cover; nothing of it is read yet. */
  constructor(world: Object3D, private readonly solid: SolidTest = () => false) {
    this.pieces = piecesOf(world, LOW, HIGH);
    this.unread = [...this.pieces];
  }

  /** Reads on for this frame's share of `dt`, the pieces nearest to (`x`, `z`) first. */
  readOn(x: number, z: number, dt: number): void {
    const next = this.nearest(x, z);
    if (next) this.read(x, z, dt * 1000 * (gap(next, x, z) < NEAR ? SHARE.near : SHARE.ahead));
  }

  /** Reads what stands within reach of (`x`, `z`) for about `ms`. */
  read(x: number, z: number, ms = Infinity): void {
    const end = performance.now() + ms;
    for (let piece = this.nearest(x, z); piece; piece = this.nearest(x, z)) {
      while (piece.read < piece.triangles) {
        if (piece.read % BETWEEN_LOOKS === 0 && performance.now() >= end) return;
        readCorners(piece, piece.read, CORNERS);
        this.addTriangle(CORNERS, piece.first + piece.read);
        piece.read++;
      }
      this.unread.splice(this.unread.indexOf(piece), 1);
    }
  }

  private nearest(x: number, z: number): Piece | null {
    let best: Piece | null = null;
    let least = REACH;
    for (const piece of this.unread) {
      const far = gap(piece, x, z);
      if (far < least) [best, least] = [piece, far];
    }
    return best;
  }

  /** True when the cell holding the point is filled. */
  filled(x: number, y: number, z: number): boolean {
    return this.chainAt(x, y, z) !== 0;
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
    let last = 0;
    for (let t = 0; t < max; t += CELL * 0.35) {
      const chain = this.chainAt(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (chain === last) continue;
      last = chain;
      for (let entry = chain; entry; entry = this.chains.before(entry)) {
        const triangle = this.chains.triangle(entry);
        const piece = this.pieceOf(triangle);
        readCorners(piece, triangle - piece.first, CORNERS);
        const at = ray.intersectTriangle(A.fromArray(CORNERS, 0), B.fromArray(CORNERS, 3), C.fromArray(CORNERS, 6), false, AT);
        if (at && at.distanceTo(o) < max) return true;
      }
    }
    return false;
  }

  /** The piece that `triangle`, counted through all of them, belongs to. */
  private pieceOf(triangle: number): Piece {
    let [low, high] = [0, this.pieces.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.pieces[middle].first <= triangle) low = middle;
      else high = middle - 1;
    }
    return this.pieces[low];
  }

  /** End of the chain of triangles in the filled cell holding the point; 0 when it is not filled. */
  private chainAt(x: number, y: number, z: number): number {
    const j = Math.floor((y - LOW) / CELL);
    if (j < 0 || j >= LAYERS) return 0;
    const i = Math.floor(x / CELL);
    const k = Math.floor(z / CELL);
    const block = this.blocks.get(blockKey(i, j, k));
    if (!block) return 0;
    const cell = cellIn(i, j, k);
    return block.surface[cell] === FULL ? block.last[cell] : 0;
  }

  /** Fills the cells the triangle `p` (three corners in a row) passes through. */
  private addTriangle(p: Float64Array, triangle: number): void {
    if (Math.max(p[1], p[4], p[7]) < LOW || Math.min(p[1], p[4], p[7]) > HIGH) return;
    const ux = p[3] - p[0];
    const uy = p[4] - p[1];
    const uz = p[5] - p[2];
    const vx = p[6] - p[0];
    const vy = p[7] - p[1];
    const vz = p[8] - p[2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (area > MASSIVE && this.covered(p)) return;
    if (area < LARGE) {
      this.addArea((p[0] + p[3] + p[6]) / 3, (p[1] + p[4] + p[7]) / 3, (p[2] + p[5] + p[8]) / 3, area, triangle);
      return;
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
    const key = blockKey(i, j, k);
    let block = this.blocks.get(key);
    if (!block) this.blocks.set(key, (block = { surface: new Uint16Array(BLOCK ** 3), last: new Int32Array(BLOCK ** 3) }));
    const cell = cellIn(i, j, k);
    block.surface[cell] = Math.min(FULL, block.surface[cell] + Math.ceil((area / MIN_AREA) * FULL));
    block.last[cell] = this.chains.add(triangle, block.last[cell]);
  }
}

/** A drawn surface this close to a collider is that collider's own face, m. */
const FACE_SLACK = 0.35;

/** What the world of `scene` draws overhead, for the lens to stay clear of (awnings and arches have no colliders). */
export function sceneryOf(scene: Scene, collision: CollisionWorld): LensGrid | null {
  const world = scene.getObjectByName('world');
  const at = new Vector3();
  return world ? new LensGrid(world, (x, y, z) => collision.near(x, z, FACE_SLACK)
    .some(({ box }) => box.distanceToPoint(at.set(x, y, z)) < FACE_SLACK)) : null;
}

/** Points of a triangle (as weights of its corners) that must all be covered: near each corner, and the middle. */
const COVER_PROBES = [[0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [1 / 3, 1 / 3, 1 / 3]] as const;
const CORNERS = new Float64Array(9);
const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const AT = new Vector3();

/** How far (`x`, `z`) is from the piece, across the ground. */
function gap({ box: { min, max } }: Piece, x: number, z: number): number {
  return Math.hypot(Math.max(min.x - x, 0, x - max.x), Math.max(min.z - z, 0, z - max.z));
}

function blockKey(i: number, j: number, k: number): number {
  return ((Math.floor(i / BLOCK) + SPAN / 2) * SPAN + Math.floor(k / BLOCK) + SPAN / 2) * STOREYS + Math.floor(j / BLOCK);
}

function cellIn(i: number, j: number, k: number): number {
  return ((j & (BLOCK - 1)) * BLOCK + (k & (BLOCK - 1))) * BLOCK + (i & (BLOCK - 1));
}
