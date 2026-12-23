// A plot of town as it looks from a good way off: every piece, whatever it is made of, welded on a coarse grid and
// painted into one mesh. A block with dressed edges falls back to its twelve triangles, a dome or a cusped arch to a few
// dozen, and the whole plot costs one draw. Runs over a million corners at load, hence the plain loops.
import { BufferAttribute, BufferGeometry } from 'three';
import { boxProjectUV } from '../batch';
import { toneOf, type MaterialKey } from '../materials';

export interface FarPiece {
  readonly key: MaterialKey;
  readonly geometry: BufferGeometry;
}

/** More cells than any piece has along one side, so a cell's three numbers fit in one. */
const CELLS = 4096;
/** Brightness of the materials that are not photographed surfaces. */
const FLAT_TONES: Partial<Record<MaterialKey, number>> = { dark: 0.006, interior: 0.02, jali: 0.5, carpet: 0.35 };
/** Lamps and pools are kept as they are, whatever the distance. */
export const NEVER_WELDED: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['glow', 'water', 'dust']);
/** Numbers kept for a joined corner: the sums of its position and colour, and how many went into it. */
const SUMS = 7;

/** One mesh of all `pieces`, corners nearer to each other than about `weld` metres joined. */
export function weldFar(pieces: readonly FarPiece[], weld: number): BufferGeometry {
  const most = pieces.reduce((sum, { geometry }) => sum + geometry.index!.count, 0) * 3;
  const out = { position: new Float32Array(most), normal: new Float32Array(most), color: new Float32Array(most) };
  let used = 0;
  for (const { key, geometry } of pieces) {
    const { corners, own, count } = joinCorners(geometry, weld);
    tone(key, corners, count);
    used = keepTriangles(geometry.index!.array, corners, own, count, out, used);
  }
  const geometry = new BufferGeometry();
  for (const [name, values] of Object.entries(out)) geometry.setAttribute(name, new BufferAttribute(values.slice(0, used), 3));
  boxProjectUV(geometry, false);
  return geometry;
}

/** Corners that share a cell meet in their middle; `own` tells which joined corner each old one went to. */
function joinCorners(geometry: BufferGeometry, weld: number): { corners: Float32Array; own: Uint32Array; count: number } {
  const position = geometry.getAttribute('position').array;
  const color = geometry.getAttribute('color').array;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  // The grid is fitted to the piece, so its far edges fall on a line as its near ones do, and a dressed edge never straddles two cells.
  const [sx, sy, sz] = [max.x - min.x, max.y - min.y, max.z - min.z].map((side) => (side > 0 ? Math.round(side / weld) / side : 0));
  const total = position.length / 3;
  const corners = new Float32Array(total * SUMS);
  const own = new Uint32Array(total);
  const byCell = new Map<number, number>();
  for (let i = 0; i < total; i++) {
    const p = i * 3;
    const cell = Math.round((position[p] - min.x) * sx) + CELLS * (Math.round((position[p + 1] - min.y) * sy) + CELLS * Math.round((position[p + 2] - min.z) * sz));
    let at = byCell.get(cell);
    if (at === undefined) byCell.set(cell, at = byCell.size);
    own[i] = at;
    const c = at * SUMS;
    for (let k = 0; k < 3; k++) {
      corners[c + k] += position[p + k];
      corners[c + 3 + k] += color[p + k];
    }
    corners[c + 6]++;
  }
  const count = byCell.size;
  for (let at = 0; at < count; at++) for (let k = 0; k < 6; k++) corners[at * SUMS + k] /= corners[at * SUMS + 6];
  return { corners, own, count };
}

/** Repaints the corners as the piece's own material would show their tint. */
function tone(key: MaterialKey, corners: Float32Array, count: number): void {
  const flat = FLAT_TONES[key];
  const { level, tint } = flat === undefined ? toneOf(key as Parameters<typeof toneOf>[0]) : { level: flat, tint: 1 };
  for (let c = 3; c < count * SUMS; c += SUMS) {
    const grey = corners[c] * 0.2126 + corners[c + 1] * 0.7152 + corners[c + 2] * 0.0722;
    for (let k = 0; k < 3; k++) corners[c + k] = (grey + (corners[c + k] - grey) * tint) * level;
  }
}

/** Writes out, from place `used` on, each triangle that still has an area, once. Returns the place after the last. */
function keepTriangles(
  index: ArrayLike<number>, corners: Float32Array, own: Uint32Array, count: number,
  out: { position: Float32Array; normal: Float32Array; color: Float32Array }, used: number,
): number {
  const seen = new Set<number>();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [own[index[i]], own[index[i + 1]], own[index[i + 2]]];
    if (a === b || b === c || c === a) continue;
    // The same three corners in the same order round are the same triangle, whichever comes first.
    const id = a < b && a < c ? a + count * (b + count * c) : b < c ? b + count * (c + count * a) : c + count * (a + count * b);
    if (seen.has(id)) continue;
    seen.add(id);
    const [p, q, r] = [a * SUMS, b * SUMS, c * SUMS];
    const [ux, uy, uz] = [corners[q] - corners[p], corners[q + 1] - corners[p + 1], corners[q + 2] - corners[p + 2]];
    const [vx, vy, vz] = [corners[r] - corners[p], corners[r + 1] - corners[p + 1], corners[r + 2] - corners[p + 2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-6) continue;
    for (const from of [p, q, r]) {
      for (let k = 0; k < 3; k++) {
        out.position[used + k] = corners[from + k];
        out.color[used + k] = corners[from + 3 + k];
      }
      out.normal[used] = nx / length;
      out.normal[used + 1] = ny / length;
      out.normal[used + 2] = nz / length;
      used += 3;
    }
  }
  return used;
}
