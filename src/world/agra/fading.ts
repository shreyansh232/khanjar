// Distance fading on top of the plain Batcher (which merges by material and plot of ground): the small pieces of each
// plot hang on a switch the renderer throws by distance, so a street far off costs its masses only. Same `add` as the
// Batcher, so every existing maker (facades, props, chhatris) can draw into it.
import { Group, InstancedMesh, LOD, Matrix4, Vector3, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three';
import { Batcher, type PieceOptions } from '../batch';
import type { MaterialKey } from '../materials';

/** Pieces no longer than `size` in any direction are not drawn when the middle of their plot is farther off than `range`, metres. */
const TIERS = [{ size: 0.95, range: 88 }, { size: 2.1, range: 165 }] as const;
/** Openings read as holes from afar, so they stay whatever their size. */
const ALWAYS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dark', 'interior', 'glow']);

const SIZE = new Vector3();
const COLUMN = new Vector3();

export class FadingBatcher extends Batcher {
  private readonly tiers = TIERS.map((tier) => ({ ...tier, batch: new Batcher() }));

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    const long = ALWAYS.has(key) ? Infinity : longestSide(source, matrix);
    const tier = this.tiers.find(({ size }) => long <= size);
    if (tier) tier.batch.add(key, source, matrix, opts);
    else super.add(key, source, matrix, opts);
  }

  override build(parent: Object3D, materials: Record<MaterialKey, Material>, shadows: boolean): void {
    super.build(parent, materials, shadows);
    for (const { batch, range } of this.tiers) {
      const pieces = new Group();
      batch.build(pieces, materials, shadows);
      for (const mesh of [...pieces.children] as Mesh[]) {
        mesh.geometry.computeBoundingSphere();
        parent.add(fading(mesh, range));
      }
    }
  }
}

function longestSide(source: BufferGeometry, matrix: Matrix4): number {
  if (!source.boundingBox) source.computeBoundingBox();
  source.boundingBox!.getSize(SIZE);
  return Math.max(...[0, 1, 2].map((i) => COLUMN.setFromMatrixColumn(matrix, i).length() * SIZE.getComponent(i)));
}

/** `mesh` shown only within `range` metres of its own middle. */
export function fading(mesh: Mesh, range: number): LOD {
  const sphere = mesh instanceof InstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere;
  if (!sphere) throw new Error(`fading needs the bounding sphere of ${mesh.name || 'a mesh'}`);
  const lod = new LOD();
  lod.position.copy(sphere.center);
  mesh.position.copy(lod.position).negate();
  mesh.updateMatrix();
  lod.addLevel(mesh, 0);
  lod.addLevel(new Group(), range);
  return lod;
}
