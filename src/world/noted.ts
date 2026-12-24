// A batch that only notes what it is given and puts the pieces together when asked, a few at a time, so that a test can
// look at every piece of the town without holding all of it at once. Used by the world's tests only.
import { Group, MeshBasicMaterial, type Box3, type BufferGeometry, type Material, type Matrix4, type Mesh } from 'three';
import { Batcher, type PieceOptions } from './batch';
import type { MaterialKey } from './materials';
import { putUp } from './meshes';

/** A square of ground, from its corner with the least x and z, m. */
export interface Square { readonly x: number; readonly z: number; readonly side: number }

export interface Note {
  readonly key: MaterialKey;
  readonly source: BufferGeometry;
  readonly matrix: Matrix4;
  readonly opts: PieceOptions | undefined;
}

/** Whether `box` has any part over the square. */
export const meets = ({ min, max }: Box3, { x, z, side }: Square): boolean => max.x >= x && min.x < x + side && max.z >= z && min.z < z + side;

/** Side of a square, and how far past its edge a piece still counts as standing on it, m. */
const SIDE = 20;
const RIM = 0.01;

/** Plain materials that carry their names. */
export const NAMED = new Proxy({} as Record<MaterialKey, Material>, { get: (_, name: string) => Object.assign(new MeshBasicMaterial(), { name }) });

export class Noted extends Batcher {
  private readonly filed = new Map<string, { readonly square: Square; readonly notes: Note[] }>();

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts?: PieceOptions): void {
    const note = { key, source, matrix: matrix.clone(), opts };
    const { min, max } = boundsOf(note).expandByScalar(RIM);
    for (let x = Math.floor(min.x / SIDE); x <= max.x / SIDE; x++) {
      for (let z = Math.floor(min.z / SIDE); z <= max.z / SIDE; z++) {
        const here = this.filed.get(`${x},${z}`) ?? { square: { x: x * SIDE, z: z * SIDE, side: SIDE }, notes: [] };
        this.filed.set(`${x},${z}`, here);
        here.notes.push(note);
      }
    }
  }

  override plant(): void {}

  /** Every square with what stands on it or reaches over it. */
  squares(): Iterable<{ readonly square: Square; readonly notes: readonly Note[] }> {
    return this.filed.values();
  }

  /** What may have a part inside `box`, by its bounds. */
  near(box: Box3): Set<Note> {
    const filed = [...this.filed.values()].flatMap(({ square, notes }) => (meets(box, square) ? notes : []));
    return new Set(filed.filter((note) => boundsOf(note).intersectsBox(box)));
  }
}

function boundsOf({ source, matrix }: Note): Box3 {
  if (!source.boundingBox) source.computeBoundingBox();
  return (source.boundingBox as Box3).clone().applyMatrix4(matrix);
}

/** These pieces as the town draws them, a mesh for each material. */
export function drawn(notes: Iterable<Note>): Mesh[] {
  const batch = new Batcher();
  for (const { key, source, matrix, opts } of notes) batch.add(key, source, matrix, opts);
  const group = new Group();
  putUp(group, batch.rest(), NAMED, false);
  return group.children as Mesh[];
}
