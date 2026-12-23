// Distance fading on top of the plain Batcher (which merges by material and plot of ground). Each plot hangs on switches
// the renderer throws by distance: its small pieces go first, then all that is left turns into one welded mesh. Same
// `add` as the Batcher, so every existing maker (facades, props, chhatris) can draw into it.
import { Group, InstancedMesh, LOD, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Batcher, byPlot, mergedMesh, type PieceOptions } from '../batch';
import { farTownMaterial, type MaterialKey } from '../materials';
import { NEVER_WELDED, weldFar, type FarPiece } from './farPlot';

/** Plots whose middle is farther off than this are drawn welded, metres. */
const WELDED_FROM = 130;
/** Pieces no longer than `size` in any direction are not drawn when the middle of their plot is farther off than `range`, metres. */
const TIERS = [{ size: 0.95, range: 88 }, { size: 2.1, range: WELDED_FROM }] as const;
/** Openings read as holes from afar, so they stay whatever their size. */
const ALWAYS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dark', 'interior', 'glow']);
/** A plot changes back only this share of the distance nearer, so standing on the line does not make it flicker. */
const RELUCTANCE = 0.06;

const SIZE = new Vector3();
const COLUMN = new Vector3();
let farTown: Promise<Material> | undefined;

export class FadingBatcher extends Batcher {
  private readonly tiers = TIERS.map((tier) => ({ ...tier, batch: new Batcher() }));

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    const long = ALWAYS.has(key) ? Infinity : longestSide(source, matrix);
    const tier = this.tiers.find(({ size }) => long <= size);
    if (tier) tier.batch.add(key, source, matrix, opts);
    else super.add(key, source, matrix, opts);
  }

  /** Like `build`, once the material for far plots has loaded. */
  async buildFading(parent: Object3D, materials: Record<MaterialKey, Material>): Promise<void> {
    const far = await (farTown ??= farTownMaterial());
    for (const plot of this.takePlots().values()) parent.add(townPlot(plot, materials, far));
    this.build(parent, materials, true);
    for (const { batch, range } of this.tiers) {
      const pieces = new Group();
      batch.build(pieces, materials, true);
      for (const mesh of [...pieces.children] as Mesh[]) {
        mesh.geometry.computeBoundingSphere();
        parent.add(fading(mesh, range));
      }
    }
  }

  /** Every piece that can be welded, by plot, taken out of the batch. */
  private takePlots(): Map<string, FarPiece[]> {
    const plots = new Map<string, FarPiece[]>();
    for (const [key, list] of this.parts) {
      if (NEVER_WELDED.has(key)) continue;
      for (const [id, pieces] of byPlot(list)) {
        plots.set(id, [...(plots.get(id) ?? []), ...pieces.map((geometry) => ({ key, geometry }))]);
      }
      this.parts.delete(key);
    }
    return plots;
  }
}

/** One plot: a mesh for each material near by, a single welded one from afar. */
function townPlot(pieces: readonly FarPiece[], materials: Record<MaterialKey, Material>, far: Material): LOD {
  const near = new Group();
  for (const key of new Set(pieces.map((p) => p.key))) {
    near.add(mergedMesh(key, pieces.filter((p) => p.key === key).map((p) => p.geometry), materials[key], true));
  }
  const welded = new Mesh(weldFar(pieces), far);
  welded.name = 'world:far town';
  welded.castShadow = welded.receiveShadow = true;
  welded.geometry.computeBoundingSphere();
  for (const { geometry } of pieces) geometry.dispose();
  const lod = new LOD();
  lod.position.copy(welded.geometry.boundingSphere!.center);
  for (const level of [near, welded]) level.position.copy(lod.position).negate();
  lod.addLevel(near, 0);
  lod.addLevel(welded, WELDED_FROM, RELUCTANCE);
  return lod;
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
  lod.addLevel(new Group(), range, RELUCTANCE);
  return lod;
}
