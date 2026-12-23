// Distance fading on top of the plain Batcher (which merges by material and plot of ground). Each plot hangs on switches
// the renderer throws by distance: its small pieces go, and all that is left turns into one welded mesh. Same `add` as
// the Batcher, so every existing maker (facades, props, chhatris) can draw into it.
import { Group, InstancedMesh, LOD, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Batcher, byPlot, mergedMesh, type PieceOptions } from '../batch';
import { farTownMaterial, type MaterialKey } from '../materials';
import { NEVER_WELDED, weldFar, type FarPiece } from './farPlot';

/** Pieces no longer than this are drawn only while the middle of their plot is nearer than `SIMPLE_FROM`, metres. */
const SMALL = 0.95;
/** Farther than this a plot is one welded mesh, and farther than `COARSE_FROM` a coarser one of its large pieces only, metres. */
const SIMPLE_FROM = 70;
const COARSE_FROM = 150;
/** Corners welded together are at most about this far apart, metres: a pixel or two at those distances. */
const SIMPLE_WELD = 0.2;
const COARSE_WELD = 0.5;
const LARGE = 2.1;
/** Openings read as holes from afar, so they stay whatever their size. */
const ALWAYS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dark', 'interior', 'glow']);
/** A plot changes back only this share of the distance nearer, so standing on the line does not make it flicker. */
const RELUCTANCE = 0.06;

const SIZE = new Vector3();
const COLUMN = new Vector3();
let farTown: Promise<Material> | undefined;

export class FadingBatcher extends Batcher {
  private readonly small = new Batcher();

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    if (!ALWAYS.has(key) && longestSide(source, matrix) <= SMALL) this.small.add(key, source, matrix, opts);
    else super.add(key, source, matrix, opts);
  }

  /** Like `build`, once the material for far plots has loaded. */
  async buildFading(parent: Object3D, materials: Record<MaterialKey, Material>): Promise<void> {
    const far = await (farTown ??= farTownMaterial());
    for (const plot of this.takePlots().values()) parent.add(townPlot(plot, materials, far));
    this.build(parent, materials, true);
    const small = new Group();
    this.small.build(small, materials, true);
    for (const mesh of [...small.children] as Mesh[]) {
      mesh.geometry.computeBoundingSphere();
      parent.add(fading(mesh, SIMPLE_FROM));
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
  const simple = welded(pieces, SIMPLE_WELD, far);
  const coarse = welded(pieces.filter(isLarge), COARSE_WELD, far);
  for (const { geometry } of pieces) geometry.dispose();
  const lod = new LOD();
  lod.name = 'world:plot';
  lod.position.copy(simple.geometry.boundingSphere!.center);
  for (const [level, from] of [[near, 0], [simple, SIMPLE_FROM], [coarse, COARSE_FROM]] as const) {
    level.position.copy(lod.position).negate();
    lod.addLevel(level, from, RELUCTANCE);
  }
  return lod;
}

function welded(pieces: readonly FarPiece[], weld: number, material: Material): Mesh {
  const mesh = new Mesh(weldFar(pieces, weld), material);
  mesh.name = 'world:far town';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.geometry.computeBoundingSphere();
  return mesh;
}

function isLarge({ geometry }: FarPiece): boolean {
  geometry.boundingBox!.getSize(SIZE);
  return Math.max(SIZE.x, SIZE.y, SIZE.z) > LARGE;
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
  lod.name = 'world:small pieces';
  lod.position.copy(sphere.center);
  mesh.position.copy(lod.position).negate();
  mesh.updateMatrix();
  lod.addLevel(mesh, 0);
  lod.addLevel(new Group(), range, RELUCTANCE);
  return lod;
}
