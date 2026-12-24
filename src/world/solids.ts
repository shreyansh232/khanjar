// What fills space in the drawn world: every box and drum among some of its pieces, so the search for clashing faces
// (coplanar.ts) can leave out those buried inside another piece. Used by the world's tests only.
import { Box3, Vector3, type BufferGeometry, type CylinderGeometry, type Matrix4 } from 'three';
import type { MaterialKey } from './materials';
import type { Note } from './noted';
import { UNIT_BOX } from './shapes';

/** Seen through: nothing behind these is hidden. */
const SEE_THROUGH: ReadonlySet<MaterialKey> = new Set(['jali', 'water', 'dust']);
/** Side of the plan squares the solids are filed under, m. */
const SQUARE = 4;

interface Solid {
  readonly toLocal: Matrix4;
  readonly inside: (local: Vector3) => boolean;
}

export class Solids {
  private readonly squares = new Map<string, Solid[]>();
  private readonly local = new Vector3();

  constructor(pieces: Iterable<Note>) {
    for (const piece of pieces) this.add(piece);
  }

  /** Shapes other than boxes and drums hide nothing. */
  private add({ key, source, matrix }: Note): void {
    const inside = SEE_THROUGH.has(key) ? undefined : insideOf(source);
    if (!inside || Math.abs(matrix.determinant()) < 1e-9) return;
    const solid = { toLocal: matrix.clone().invert(), inside };
    source.computeBoundingBox();
    const { min, max } = (source.boundingBox as Box3).clone().applyMatrix4(matrix);
    for (let x = Math.floor(min.x / SQUARE); x <= max.x / SQUARE; x++) {
      for (let z = Math.floor(min.z / SQUARE); z <= max.z / SQUARE; z++) {
        const square = this.squares.get(`${x},${z}`);
        if (square) square.push(solid);
        else this.squares.set(`${x},${z}`, [solid]);
      }
    }
  }

  has(point: Vector3): boolean {
    const square = this.squares.get(`${Math.floor(point.x / SQUARE)},${Math.floor(point.z / SQUARE)}`) ?? [];
    return square.some(({ toLocal, inside }) => inside(this.local.copy(point).applyMatrix4(toLocal)));
  }
}

/** Whether a point in the shape's own frame is within it: the unit box, or a drum out to its narrower end. */
function insideOf(source: BufferGeometry): Solid['inside'] | undefined {
  if (source === UNIT_BOX) return (p) => Math.abs(p.x) < 0.5 && Math.abs(p.z) < 0.5 && p.y > 0 && p.y < 1;
  if (source.type !== 'CylinderGeometry') return undefined;
  const { radiusTop, radiusBottom, radialSegments } = (source as CylinderGeometry).parameters;
  const reach = Math.min(radiusTop, radiusBottom) * Math.cos(Math.PI / radialSegments);
  source.computeBoundingBox();
  const { min, max } = source.boundingBox as Box3;
  return (p) => p.y > min.y && p.y < max.y && Math.hypot(p.x, p.z) < reach;
}
