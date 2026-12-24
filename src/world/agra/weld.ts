// Simpler shapes for pieces seen from some way off: corners nearer to each other than a given distance are joined, and
// triangles that lose their area are left out. A block with dressed edges falls back to its twelve triangles, a dome or a
// cusped arch to what its outline needs. Runs over millions of corners at load, hence the plain loops.
import { BufferAttribute, BufferGeometry } from 'three';
import { grainOf, layUV } from '../batch';
import { packed } from '../lean';

/** Numbers kept for a corner: place, colour and normal, three each, then how many corners were joined into it. */
export const STRIDE = 10;
export const COLOR = 3;
const NORMAL = 6;
const TALLY = 9;
/** More cells than any piece has along one side, so a cell's three numbers fit in one. */
const CELLS = 4096;
/** Up to this many corners it is quicker to look through all cells than to keep a map of them. */
const FEW = 64;
/** How far (m) inside a block's edge the mean of its dressed corner can lie. */
const DRESSED = 0.02;
/** Thinner than this (m) a piece is a sheet. */
const THINNEST = 0.012;
/** Where a triangle faces nearly as its corner does on average, the surface is round there and is lit as such. */
const ROUND = 0.8;

/** A piece as corners and the triangles between them; every corner is there once, whatever faces meet in it. */
export interface Shape {
  readonly corners: Float32Array;
  readonly count: number;
  readonly index: ArrayLike<number>;
}

/** A piece as it was made. */
export function shapeOf(geometry: BufferGeometry): Shape {
  const [position, color, normal] = ['position', 'color', 'normal'].map((name) => geometry.getAttribute(name).array);
  const count = position.length / 3;
  const corners = new Float32Array(count * STRIDE);
  for (let i = 0, c = 0; i < position.length; i += 3, c += STRIDE) {
    for (let k = 0; k < 3; k++) {
      corners[c + k] = position[i + k];
      corners[c + COLOR + k] = color[i + k];
      corners[c + NORMAL + k] = normal[i + k];
    }
    corners[c + TALLY] = 1;
  }
  return { corners, count, index: geometry.index!.array };
}

/** The same piece with corners that share a cell of about `size` metres joined in their middle. */
export function simplify({ corners: from, count: total, index }: Shape, size: number): Shape {
  const [low, high] = boundsOf(from, total);
  // The grid is fitted to the piece, so its far edges fall on a line as its near ones do, and a dressed edge never straddles two cells.
  const [sx, sy, sz] = [0, 1, 2].map((k) => {
    const side = high[k] - low[k];
    // What lies flat keeps its thickness, or the cover of a bed would sink into the bed; a flattened trim still stands before its wall.
    const least = k === 1 ? 1 : 0;
    return side < THINNEST ? 0 : Math.max(least, Math.round(side / size)) / side;
  });
  const corners = new Float32Array(total * STRIDE);
  const own = new Uint32Array(total);
  const cells: number[] = [];
  const byCell = total > FEW ? new Map<number, number>() : null;
  for (let i = 0, c = 0; i < total; i++, c += STRIDE) {
    const cell = Math.round((from[c] - low[0]) * sx) + CELLS * (Math.round((from[c + 1] - low[1]) * sy) + CELLS * Math.round((from[c + 2] - low[2]) * sz));
    let at = byCell ? byCell.get(cell) ?? -1 : cells.indexOf(cell);
    if (at < 0) {
      at = cells.push(cell) - 1;
      byCell?.set(cell, at);
    }
    own[i] = at;
    const weight = from[c + TALLY];
    for (let k = 0; k < TALLY; k++) corners[at * STRIDE + k] += from[c + k] * weight;
    corners[at * STRIDE + TALLY] += weight;
  }
  settle(corners, cells.length, low, high);
  return { corners: corners.slice(0, cells.length * STRIDE), count: cells.length, index: standing(index, own, cells.length) };
}

/** Turns sums into means. The mean of a dressed corner lies a little inside the piece: out to the true edge, or gaps would open between neighbours. */
function settle(corners: Float32Array, count: number, low: readonly number[], high: readonly number[]): void {
  for (let c = 0; c < count * STRIDE; c += STRIDE) {
    for (let k = 0; k < NORMAL; k++) corners[c + k] /= corners[c + TALLY];
    for (let k = 0; k < 3; k++) {
      if (corners[c + k] - low[k] < DRESSED) corners[c + k] = low[k];
      else if (high[k] - corners[c + k] < DRESSED) corners[c + k] = high[k];
    }
    const length = Math.hypot(corners[c + NORMAL], corners[c + NORMAL + 1], corners[c + NORMAL + 2]) || 1;
    for (let k = NORMAL; k < TALLY; k++) corners[c + k] /= length;
  }
}

/** The triangles that still have three corners, each once. */
function standing(index: ArrayLike<number>, own: Uint32Array, count: number): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [own[index[i]], own[index[i + 1]], own[index[i + 2]]];
    if (a === b || b === c || c === a) continue;
    // The same three corners in the same order round are the same triangle, whichever comes first.
    const id = a < b && a < c ? a + count * (b + count * c) : b < c ? b + count * (c + count * a) : c + count * (a + count * b);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(a, b, c);
  }
  return out;
}

function boundsOf(corners: Float32Array, count: number): [number[], number[]] {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let c = 0; c < count * STRIDE; c += STRIDE) {
    for (let k = 0; k < 3; k++) {
      if (corners[c + k] < low[k]) low[k] = corners[c + k];
      if (corners[c + k] > high[k]) high[k] = corners[c + k];
    }
  }
  return [low, high];
}

/** Draws shapes into one geometry: flat faces lit flat, round ones round, texture laid in metres and, with `grain`, along each piece. */
export function drawn(shapes: readonly Shape[], grain: boolean): BufferGeometry {
  const most = shapes.reduce((sum, s) => sum + s.index.length, 0);
  const [position, normal, color] = [0, 1, 2].map(() => new Float32Array(most * 3));
  const uv = new Float32Array(most * 2);
  const index = new Uint32Array(most);
  let [corner, place] = [0, 0];
  for (const { corners, count, index: triangles } of shapes) {
    const along = grain ? grainOf(boundsOf(corners, count), corners[0], corners[2]) : null;
    /** For each corner the last one drawn there, and for each drawn one the one before it at the same corner. */
    const last = new Int32Array(count).fill(-1);
    const before: number[] = [];
    const first = corner;
    for (let t = 0; t < triangles.length; t += 3) {
      const facing = facingOf(corners, triangles[t] * STRIDE, triangles[t + 1] * STRIDE, triangles[t + 2] * STRIDE);
      if (!facing) continue;
      for (let v = 0; v < 3; v++) {
        const at = triangles[t + v];
        const c = at * STRIDE;
        const round = facing[0] * corners[c + NORMAL] + facing[1] * corners[c + NORMAL + 1] + facing[2] * corners[c + NORMAL + 2] > ROUND;
        const [nx, ny, nz] = round ? [corners[c + NORMAL], corners[c + NORMAL + 1], corners[c + NORMAL + 2]] : facing;
        let same = last[at];
        while (same >= 0 && normal[same * 3] * nx + normal[same * 3 + 1] * ny + normal[same * 3 + 2] * nz < 0.9999) same = before[same - first];
        if (same < 0) {
          same = corner++;
          before.push(last[at]);
          last[at] = same;
          for (let k = 0; k < 3; k++) {
            position[same * 3 + k] = corners[c + k];
            color[same * 3 + k] = corners[c + COLOR + k];
          }
          normal.set([nx, ny, nz], same * 3);
          layUV(uv, same, corners[c], corners[c + 1], corners[c + 2], nx, ny, nz, along);
        }
        index[place++] = same;
      }
    }
  }
  const out = new BufferGeometry();
  for (const [name, values] of [['position', position], ['normal', normal], ['color', color]] as const) out.setAttribute(name, new BufferAttribute(values.slice(0, corner * 3), 3));
  out.setAttribute('uv', new BufferAttribute(uv.slice(0, corner * 2), 2));
  packed(out);
  return out.setIndex(new BufferAttribute(corner < 65536 ? Uint16Array.from(index.subarray(0, place)) : index.slice(0, place), 1));
}

/** Which way a triangle faces, or null if it has no area. */
function facingOf(corners: Float32Array, p: number, q: number, r: number): [number, number, number] | null {
  const [ux, uy, uz] = [corners[q] - corners[p], corners[q + 1] - corners[p + 1], corners[q + 2] - corners[p + 2]];
  const [vx, vy, vz] = [corners[r] - corners[p], corners[r + 1] - corners[p + 1], corners[r + 2] - corners[p + 2]];
  const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.sqrt(x * x + y * y + z * z);
  return length < 1e-6 ? null : [x / length, y / length, z / length];
}
