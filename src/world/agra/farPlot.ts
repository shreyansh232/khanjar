// The two simpler ways to draw a plot of town: from across a street or two, the same materials on plainer shapes; from a
// good way off, every piece painted into one mesh, whatever it is made of, for a single draw.
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boxProjectUV, isGrained } from '../batch';
import { toneOf, type MaterialKey } from '../materials';
import { COLOR, joinCorners, STRIDE, Triangles } from './weld';

export interface FarPiece {
  readonly key: MaterialKey;
  readonly geometry: BufferGeometry;
}

/** Brightness of the materials that are not photographed surfaces. */
const FLAT_TONES: Partial<Record<MaterialKey, number>> = { dark: 0.006, interior: 0.02, jali: 0.5, carpet: 0.35 };
/** Lamps and pools are kept as they are, whatever the distance. */
export const NEVER_WELDED: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['glow', 'water', 'dust']);

/** One mesh of all `pieces`, corners nearer to each other than about `weld` metres joined, in the colours their materials would show. */
export function weldFar(pieces: readonly FarPiece[], weld: number): BufferGeometry {
  const out = new Triangles(countOf(pieces.map((p) => p.geometry)));
  for (const { key, geometry } of pieces) {
    const joined = joinCorners(geometry, weld);
    tone(key, joined.corners, joined.count);
    out.add(geometry.index!.array, joined);
  }
  const geometry = out.geometry();
  boxProjectUV(geometry, false);
  return geometry;
}

/** Pieces of one material, plainer, still to be drawn with that material. Null for materials that carry a picture of their own. */
export function weldOwn(key: MaterialKey, pieces: readonly BufferGeometry[], weld: number): BufferGeometry | null {
  if (key in FLAT_TONES) return null;
  const plain = (group: readonly BufferGeometry[]): BufferGeometry => {
    const out = new Triangles(countOf(group));
    for (const geometry of group) out.add(geometry.index!.array, joinCorners(geometry, weld));
    const geometry = out.geometry();
    boxProjectUV(geometry, isGrained(key));
    return geometry;
  };
  if (!isGrained(key)) return plain(pieces);
  // The grain follows each piece of timber, where other surfaces lie the same way on all of them.
  const boards = pieces.map((p) => plain([p])).filter((g) => g.getAttribute('position').count > 0);
  return boards.length ? mergeGeometries(boards) : null;
}

const countOf = (list: readonly BufferGeometry[]): number => list.reduce((sum, g) => sum + g.index!.count / 3, 0);

/** Repaints the corners as the piece's own material would show their tint. */
function tone(key: MaterialKey, corners: Float32Array, count: number): void {
  const flat = FLAT_TONES[key];
  const { level, tint } = flat === undefined ? toneOf(key as Parameters<typeof toneOf>[0]) : { level: flat, tint: 1 };
  for (let c = COLOR; c < count * STRIDE; c += STRIDE) {
    const grey = corners[c] * 0.2126 + corners[c + 1] * 0.7152 + corners[c + 2] * 0.0722;
    for (let k = 0; k < 3; k++) corners[c + k] = (grey + (corners[c + k] - grey) * tint) * level;
  }
}
