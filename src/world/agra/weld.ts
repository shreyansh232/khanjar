// Simpler shapes for pieces seen from some way off: corners nearer to each other than a given distance are joined, and
// triangles that lose their area are left out. A block with dressed edges falls back to its twelve triangles, a dome or a
// cusped arch to what its outline needs. Runs over millions of corners at load, hence the plain loops.
import { BufferAttribute, BufferGeometry } from 'three';

/** A piece's corners once joined. */
export interface Joined {
  /** For each corner: place, colour and normal, three numbers each, then how many corners went into it. */
  readonly corners: Float32Array;
  readonly count: number;
  /** The joined corner each old one went to. */
  readonly own: Uint32Array;
}

/** Numbers kept for a joined corner, and where its colour, normal and tally begin. */
export const STRIDE = 10;
export const COLOR = 3;
const NORMAL = 6;
const TALLY = 9;
/** More cells than any piece has along one side, so a cell's three numbers fit in one. */
const CELLS = 4096;
/** How far (m) inside a block's edge the mean of its dressed corner can lie. */
const DRESSED = 0.02;
/** Where a triangle faces nearly as its corner does on average, the surface is round there and is lit as such. */
const ROUND = 0.8;

/** Corners that share a cell of about `size` metres meet in their middle. */
export function joinCorners(geometry: BufferGeometry, size: number): Joined {
  const [position, color, normal] = ['position', 'color', 'normal'].map((name) => geometry.getAttribute(name).array);
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  // The grid is fitted to the piece, so its far edges fall on a line as its near ones do, and a dressed edge never straddles two cells.
  const [sx, sy, sz] = [max.x - min.x, max.y - min.y, max.z - min.z].map((side) => (side > 0 ? Math.round(side / size) / side : 0));
  const total = position.length / 3;
  const corners = new Float32Array(total * STRIDE);
  const own = new Uint32Array(total);
  const byCell = new Map<number, number>();
  for (let i = 0; i < total; i++) {
    const p = i * 3;
    const cell = Math.round((position[p] - min.x) * sx) + CELLS * (Math.round((position[p + 1] - min.y) * sy) + CELLS * Math.round((position[p + 2] - min.z) * sz));
    let at = byCell.get(cell);
    if (at === undefined) byCell.set(cell, at = byCell.size);
    own[i] = at;
    const c = at * STRIDE;
    for (let k = 0; k < 3; k++) {
      corners[c + k] += position[p + k];
      corners[c + COLOR + k] += color[p + k];
      corners[c + NORMAL + k] += normal[p + k];
    }
    corners[c + TALLY]++;
  }
  const count = byCell.size;
  const [low, high] = [min.toArray(), max.toArray()];
  for (let c = 0; c < count * STRIDE; c += STRIDE) {
    for (let k = 0; k < NORMAL; k++) corners[c + k] /= corners[c + TALLY];
    // The mean of a dressed corner lies a little inside it: out to the true edge, or gaps would open between neighbours.
    for (let k = 0; k < 3; k++) {
      if (corners[c + k] - low[k] < DRESSED) corners[c + k] = low[k];
      else if (high[k] - corners[c + k] < DRESSED) corners[c + k] = high[k];
    }
    const length = Math.hypot(corners[c + NORMAL], corners[c + NORMAL + 1], corners[c + NORMAL + 2]) || 1;
    for (let k = NORMAL; k < TALLY; k++) corners[c + k] /= length;
  }
  return { corners, own, count };
}

/** Collects triangles of joined pieces into one geometry. */
export class Triangles {
  private readonly position: Float32Array;
  private readonly normal: Float32Array;
  private readonly color: Float32Array;
  private used = 0;

  /** `most`: how many triangles may come. */
  constructor(most: number) {
    [this.position, this.normal, this.color] = [0, 1, 2].map(() => new Float32Array(most * 9)) as [Float32Array, Float32Array, Float32Array];
  }

  /** Adds each triangle that still has an area, once. */
  add(index: ArrayLike<number>, { corners, own, count }: Joined): void {
    const seen = new Set<number>();
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [own[index[i]], own[index[i + 1]], own[index[i + 2]]];
      if (a === b || b === c || c === a) continue;
      // The same three corners in the same order round are the same triangle, whichever comes first.
      const id = a < b && a < c ? a + count * (b + count * c) : b < c ? b + count * (c + count * a) : c + count * (a + count * b);
      if (seen.has(id)) continue;
      seen.add(id);
      this.put(corners, a * STRIDE, b * STRIDE, c * STRIDE);
    }
  }

  private put(corners: Float32Array, p: number, q: number, r: number): void {
    const [ux, uy, uz] = [corners[q] - corners[p], corners[q + 1] - corners[p + 1], corners[q + 2] - corners[p + 2]];
    const [vx, vy, vz] = [corners[r] - corners[p], corners[r + 1] - corners[p + 1], corners[r + 2] - corners[p + 2]];
    const facing = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(facing[0], facing[1], facing[2]);
    if (length < 1e-6) return;
    for (const from of [p, q, r]) {
      const n = from + NORMAL;
      const round = (facing[0] * corners[n] + facing[1] * corners[n + 1] + facing[2] * corners[n + 2]) / length > ROUND;
      for (let k = 0; k < 3; k++) {
        this.position[this.used] = corners[from + k];
        this.color[this.used] = corners[from + COLOR + k];
        this.normal[this.used++] = round ? corners[n + k] : facing[k] / length;
      }
    }
  }

  geometry(): BufferGeometry {
    const out = new BufferGeometry();
    for (const [name, values] of [['position', this.position], ['normal', this.normal], ['color', this.color]] as const) {
      out.setAttribute(name, new BufferAttribute(values.slice(0, this.used), 3));
    }
    return out;
  }
}
