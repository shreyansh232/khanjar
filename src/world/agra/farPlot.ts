// A plot of town as it looks from more than a hundred metres off: every large piece, whatever it is made of, welded on a
// coarse grid and painted into one mesh. A block with dressed edges falls back to its twelve triangles, a dome or a
// cusped arch to a few dozen, and the whole plot costs one draw.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { boxProjectUV } from '../batch';
import { toneOf, type MaterialKey } from '../materials';

export interface FarPiece {
  readonly key: MaterialKey;
  readonly geometry: BufferGeometry;
}

/** Corners nearer to each other than about this become one, m: under a pixel or two at the distance these are seen from. */
const WELD = 0.45;
/** More cells than any piece has along one side, so a cell's three numbers fit in one. */
const CELLS = 4096;
/** Brightness of the materials that are not photographed surfaces. */
const FLAT_TONES: Partial<Record<MaterialKey, number>> = { dark: 0.006, interior: 0.02, jali: 0.5, carpet: 0.35 };
/** Lamps and pools are kept as they are, whatever the distance. */
export const NEVER_WELDED: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['glow', 'water', 'dust']);

const [A, B, C, NORMAL] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

type Triple = readonly [number, number, number];
interface Corner { readonly at: Triple; readonly paint: Triple }
interface Triangles { readonly position: number[]; readonly normal: number[]; readonly color: number[] }

export function weldFar(pieces: readonly FarPiece[]): BufferGeometry {
  const out: Triangles = { position: [], normal: [], color: [] };
  for (const piece of pieces) {
    const { corners, own } = joinCorners(piece);
    keepTriangles(piece.geometry, corners, own, out);
  }
  const geometry = new BufferGeometry();
  for (const [name, values] of Object.entries(out)) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), 3));
  boxProjectUV(geometry, false);
  return geometry;
}

/** Corners that share a cell meet in their middle; `own` tells which joined corner each old one went to. */
function joinCorners({ key, geometry }: FarPiece): { corners: Corner[]; own: number[] } {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min } = geometry.boundingBox!;
  const byCell = new Map<number, number>();
  const sums: number[][] = [];
  const own = Array.from({ length: position.count }, (_, i) => {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [cx, cy, cz] = [x - min.x, y - min.y, z - min.z].map((v) => Math.round(v / WELD));
    const cell = cx + CELLS * (cy + CELLS * cz);
    let at = byCell.get(cell);
    if (at === undefined) byCell.set(cell, at = sums.push([0, 0, 0, 0, 0, 0, 0]) - 1);
    const sum = sums[at];
    [x, y, z, color.getX(i), color.getY(i), color.getZ(i), 1].forEach((v, k) => { sum[k] += v; });
    return at;
  });
  return { own, corners: sums.map(([x, y, z, r, g, b, n]) => ({ at: [x / n, y / n, z / n], paint: toned(key, r / n, g / n, b / n) })) };
}

/** Writes out each triangle that still has an area, once. */
function keepTriangles({ index }: BufferGeometry, corners: readonly Corner[], own: readonly number[], out: Triangles): void {
  if (!index) throw new Error('a far piece needs an index');
  const seen = new Set<number>();
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [own[index.getX(i)], own[index.getX(i + 1)], own[index.getX(i + 2)]];
    if (a === b || b === c || c === a) continue;
    const first = Math.min(a, b, c);
    const [p, q, r] = first === a ? [a, b, c] : first === b ? [b, c, a] : [c, a, b];
    const id = p + corners.length * (q + corners.length * r);
    if (seen.has(id)) continue;
    seen.add(id);
    const triangle = [corners[p], corners[q], corners[r]];
    A.set(...triangle[0].at);
    NORMAL.subVectors(B.set(...triangle[1].at), A).cross(C.set(...triangle[2].at).sub(A));
    if (NORMAL.lengthSq() < 1e-8) continue;
    NORMAL.normalize();
    for (const { at, paint } of triangle) {
      out.position.push(...at);
      out.normal.push(NORMAL.x, NORMAL.y, NORMAL.z);
      out.color.push(...paint);
    }
  }
}

/** A piece's tint as its own material would show it. */
function toned(key: MaterialKey, r: number, g: number, b: number): Triple {
  const flat = FLAT_TONES[key];
  if (flat !== undefined) return [r * flat, g * flat, b * flat];
  const { level, tint } = toneOf(key as Parameters<typeof toneOf>[0]);
  const grey = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const shown = (v: number): number => (grey + (v - grey) * tint) * level;
  return [shown(r), shown(g), shown(b)];
}
