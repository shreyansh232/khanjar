// Distance fading on top of the plain Batcher (which merges by material and plot of ground): the small pieces of each
// plot hang on a switch the renderer throws by distance, so a street far off costs its masses only. Same `add` as the
// Batcher, so every existing maker (facades, props, chhatris) can draw into it.
import { Group, InstancedMesh, LOD, Matrix4, Vector3, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three';
import { Batcher, type PieceOptions } from '../batch';
import type { MaterialKey } from '../materials';

/** Pieces no longer than this in any direction are detail... */
const DETAIL_SIZE = 0.95;
/** ...and are not drawn when the middle of their plot is farther off than this, metres. */
const DETAIL_RANGE = 88;
/** Openings read as holes from afar, so they stay whatever their size. */
const ALWAYS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dark', 'interior', 'glow']);

const SIZE = new Vector3();
const COLUMN = new Vector3();

export class FadingBatcher extends Batcher {
  private readonly detail = new Batcher();

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    if (!ALWAYS.has(key) && longestSide(source, matrix) <= DETAIL_SIZE) this.detail.add(key, source, matrix, opts);
    else super.add(key, source, matrix, opts);
  }

  override build(parent: Object3D, materials: Record<MaterialKey, Material>, shadows: boolean): void {
    super.build(parent, materials, shadows);
    const small = new Group();
    this.detail.build(small, materials, shadows);
    for (const mesh of [...small.children] as Mesh[]) {
      mesh.geometry.computeBoundingSphere();
      parent.add(fading(mesh));
    }
  }
}

function longestSide(source: BufferGeometry, matrix: Matrix4): number {
  if (!source.boundingBox) source.computeBoundingBox();
  source.boundingBox!.getSize(SIZE);
  return Math.max(...[0, 1, 2].map((i) => COLUMN.setFromMatrixColumn(matrix, i).length() * SIZE.getComponent(i)));
}

/** `mesh` shown only within `range` metres of its own middle. */
export function fading(mesh: Mesh, range = DETAIL_RANGE): LOD {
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
