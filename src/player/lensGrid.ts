// What the lens must not end up behind that has no collider: awnings, tent cloth, arches, balconies, boughs. A coarse
// grid of filled cells, read from whatever the world draws overhead, so new scenery counts by itself.
// Reading it all takes seconds, so a worker does it, what stands round the player first; until a piece is read the lens
// has only the colliders to go by.
import { type Object3D, type Ray, type Scene, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { besideColliders, CELL, HIGH, LensCells, LOW, type SolidTest } from './lensCells';
import { LensReader } from './lensReader';
import { type Piece, piecesOf, shapeOf } from './scenery';
import { readCorners } from './shape';

/** Scenery is read once he is this near it, m. */
const REACH = 30;
/** So many pieces a frame, in turn, are looked at for whether he has come near them. */
const LOOKS = 100;
/** So many triangles more count like a metre farther away. */
const PATIENCE = 5000;
/** The grid may grow to this many bytes before what lies behind him goes. */
const ROOM = 40_000_000;
/**
 * Entering what the worker has read may take this much of a frame, ms, or `HURRY` while something this near him is still
 * missing; without a worker reading it here may take that. None of it right after a frame that took longer than `LATE`, s.
 */
const CALM = 0.3;
const HURRY = 1;
const NEAR = 8;
const LATE = 1 / 45;
/** The clock is asked every so many triangles at the latest. */
const AT_ONCE = 32;

export class LensGrid {
  private cells: LensCells;
  /** The grid that `cells` takes the place of, for as long as that is still being filled. */
  private older: LensCells | null = null;
  private readonly pieces: readonly Piece[];
  private unread: Set<Piece>;
  /** Those that he has come near. */
  private near: Piece[] = [];
  /** How many pieces have been looked at since `cells` was new. */
  private looked = 0;
  private reader: LensReader | null = null;
  /** The last frame's reading was left out. */
  private rested = false;

  /** The grid of everything drawn under `world` that `solid` does not already cover; nothing of it is read yet. */
  constructor(world: Object3D, private readonly solid?: SolidTest, private room = ROOM) {
    this.pieces = piecesOf(world, LOW, HIGH);
    this.unread = new Set(this.pieces);
    this.cells = new LensCells(solid);
  }

  /** From now on a worker reads, which knows the colliders of `collision`. */
  readAside(collision: CollisionWorld): void {
    this.reader = new LensReader(collision.colliders, (pieces) => {
      for (const piece of pieces) this.unread.add(piece);
      this.reader = null;
    });
  }

  /** Call every frame, `dt` after the last one: has what stands round (`x`, `z`) read, the nearest first. */
  readOn(x: number, z: number, dt: number): void {
    this.rested = dt > LATE && !this.rested;
    if (this.rested) return;
    if (this.reader) {
      this.lookRound(x, z, LOOKS);
      const hurry = this.reader.pending.some((piece) => gap(piece, x, z) < NEAR);
      this.reader.tick(() => this.nearest(x, z), this.cells, hurry ? HURRY : CALM);
    } else {
      this.read(x, z, HURRY);
    }
    this.renew();
  }

  /** Reads what stands within reach of (`x`, `z`) here and now, for about `ms`. */
  read(x: number, z: number, ms = Infinity): void {
    this.lookRound(x, z, ms === Infinity ? this.pieces.length : LOOKS);
    const end = performance.now() + ms;
    for (let piece = this.nearest(x, z); piece; piece = this.nearest(x, z)) {
      while (piece.read < piece.triangles) {
        if (performance.now() >= end) {
          this.near.push(piece);
          return;
        }
        this.readSome(piece);
      }
    }
  }

  /** What lies far behind him goes: once the grid has grown too big, a new one is filled round him and takes its place. */
  private renew(): void {
    if (this.near.length || this.reader?.pending.length || this.looked < this.pieces.length) return;
    if (this.older) {
      this.older = null;
      // What stands round him may alone be more than that: it must not start afresh for ever.
      this.room = Math.max(this.room, this.cells.bytes * 1.5);
    } else if (this.cells.bytes > this.room) {
      this.older = this.cells;
      this.cells = new LensCells(this.solid);
      this.unread = new Set(this.pieces);
      this.looked = 0;
      for (const piece of this.pieces) piece.read = 0;
    }
  }

  /** Looks at the next `count` pieces, and notes those that are unread and within reach. */
  private lookRound(x: number, z: number, count: number): void {
    for (let i = Math.min(count, this.pieces.length); i > 0; i--) {
      const piece = this.pieces[this.looked++ % this.pieces.length];
      if (this.unread.has(piece) && gap(piece, x, z) < REACH) {
        this.unread.delete(piece);
        this.near.push(piece);
      }
    }
  }

  /**
   * Takes the piece to read next off the near ones, or none. A long one waits for the boughs and awnings beside it, which
   * are read in no time.
   */
  private nearest(x: number, z: number): Piece | null {
    let [best, least] = [-1, Infinity];
    for (let i = 0; i < this.near.length; i++) {
      const wait = gap(this.near[i], x, z) + this.near[i].triangles / PATIENCE;
      if (wait < least) [best, least] = [i, wait];
    }
    if (best < 0) return null;
    const piece = this.near[best];
    this.near[best] = this.near[this.near.length - 1];
    this.near.pop();
    return piece;
  }

  /** Reads a few triangles, or up to the first that takes long. */
  private readSome(piece: Piece): void {
    const stop = Math.min(piece.triangles, piece.read + AT_ONCE);
    const shape = (piece.shape ??= shapeOf(piece));
    while (piece.read < stop) {
      readCorners(shape, piece.read, CORNERS);
      if (this.cells.addTriangle(CORNERS, piece.first + piece.read++)) return;
    }
  }

  /** True when the cell holding the point is filled. */
  filled(x: number, y: number, z: number): boolean {
    return this.cells.chainAt(x, y, z) !== 0 || (this.older !== null && this.older.chainAt(x, y, z) !== 0);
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
    return this.crossesIn(this.cells, ray, max) || (this.older !== null && this.crossesIn(this.older, ray, max));
  }

  private crossesIn(cells: LensCells, ray: Ray, max: number): boolean {
    const { origin: o, direction: d } = ray;
    const { chains } = cells;
    let last = 0;
    for (let t = 0; t < max; t += CELL * 0.35) {
      const chain = cells.chainAt(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (chain === last) continue;
      last = chain;
      for (let entry = chain; entry; entry = chains.before(entry)) {
        const triangle = chains.triangle(entry);
        const piece = this.pieceOf(triangle);
        readCorners(piece.shape ??= shapeOf(piece), triangle - piece.first, CORNERS);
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
}

/** What the world of `scene` draws overhead, for the lens to stay clear of (awnings and arches have no colliders). */
export function sceneryOf(scene: Scene, collision: CollisionWorld): LensGrid | null {
  const world = scene.getObjectByName('world');
  if (!world) return null;
  const grid = new LensGrid(world, besideColliders((x, z, radius) => collision.near(x, z, radius)));
  if (typeof Worker !== 'undefined') grid.readAside(collision);
  return grid;
}

const CORNERS = new Float64Array(9);
const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const AT = new Vector3();

/** How far (`x`, `z`) is from the piece, across the ground. */
function gap({ box: { min, max } }: Piece, x: number, z: number): number {
  return Math.hypot(Math.max(min.x - x, 0, x - max.x), Math.max(min.z - z, 0, z - max.z));
}
