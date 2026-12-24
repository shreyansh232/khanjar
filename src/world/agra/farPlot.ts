// The simpler ways to draw a plot of town: from across a street, the same materials on plainer shapes; from a good way
// off, every piece painted into one mesh, whatever it is made of, for a single draw.
import type { BufferGeometry } from 'three';
import { isGrained } from '../batch';
import { toneOf, type MaterialKey } from '../materials';
import { COLOR, drawn, shapeOf, simplify, STRIDE, type Shape } from './weld';

export interface FarPiece {
  readonly key: MaterialKey;
  readonly geometry: BufferGeometry;
}
/** A piece made plainer once; every step farther off starts from it. */
export interface PlainPiece {
  readonly key: MaterialKey;
  readonly shape: Shape;
}

/** Brightness of the materials that are not photographed surfaces. */
const FLAT_TONES: Partial<Record<MaterialKey, number>> = { dark: 0.006, interior: 0.02, jali: 0.5, carpet: 0.35, opening: 0.035 };
/** Lamps and pools are kept as they are, whatever the distance. */
export const NEVER_WELDED: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['glow', 'water', 'dust']);
/** Whether a material carries a picture of its own, which plainer shapes would tear. */
export const isPicture = (key: MaterialKey): boolean => key in FLAT_TONES;

/** `piece` with corners nearer to each other than about `weld` metres joined. */
export const plainer = ({ key, geometry }: FarPiece, weld: number): PlainPiece => ({ key, shape: simplify(shapeOf(geometry), weld) });

/** One mesh of all `pieces`, still to be drawn with their one material. */
export const drawOwn = (key: MaterialKey, pieces: readonly PlainPiece[]): BufferGeometry => drawn(pieces.map((p) => p.shape), isGrained(key));

/** One mesh of all `pieces`, made plainer again by `weld`, in the colours their materials would show. */
export function drawFar(pieces: readonly PlainPiece[], weld: number): BufferGeometry {
  return drawn(pieces.map(({ key, shape }) => {
    const simple = simplify(shape, weld);
    tone(key, simple.corners);
    return simple;
  }), false);
}

/** Repaints the corners as the piece's own material would show their tint. */
function tone(key: MaterialKey, corners: Float32Array): void {
  const flat = FLAT_TONES[key];
  if (key === 'opening') { // it keeps its measures where others keep their colour
    for (let c = COLOR; c < corners.length; c += STRIDE) corners.fill(flat!, c, c + 3);
    return;
  }
  const { level, tint } = flat === undefined ? toneOf(key as Parameters<typeof toneOf>[0]) : { level: flat, tint: 1 };
  for (let c = COLOR; c < corners.length; c += STRIDE) {
    const grey = corners[c] * 0.2126 + corners[c + 1] * 0.7152 + corners[c + 2] * 0.0722;
    for (let k = 0; k < 3; k++) corners[c + k] = (grey + (corners[c + k] - grey) * tint) * level;
  }
}
