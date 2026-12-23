// Distance fading on top of the plain Batcher (which merges by material and plot of ground). Each plot hangs on switches
// the renderer throws by distance: near by a mesh for each material, farther off one welded mesh for them all. Small
// pieces are simplified sooner and then not drawn at all. Same `add` as the Batcher, so every existing maker (facades,
// props, chhatris) can draw into it.
import { Group, InstancedMesh, LOD, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Batcher, byPlot, mergedMesh, type PieceOptions } from '../batch';
import { farTownMaterial, type MaterialKey } from '../materials';
import { NEVER_WELDED, weldFar, type FarPiece } from './farPlot';

/** From how far off (m, to the middle of the plot) a plot is welded, how close together (m) corners must be to be joined, and which pieces stay. */
interface Step { readonly from: number; readonly weld: number; readonly longer?: number }

/** Longest side of a small piece, m. */
const SMALL = 0.95;
const SMALL_STEPS: readonly Step[] = [{ from: 45, weld: 0.08 }];
/** Small pieces are not drawn beyond this, m. */
const SMALL_REACH = 70;
const LARGE_STEPS: readonly Step[] = [{ from: 70, weld: 0.2 }, { from: 150, weld: 0.5, longer: 2.1 }];
/** Openings read as holes from afar, so they stay whatever their size. */
const ALWAYS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dark', 'interior', 'glow']);
/** A plot changes back only this share of the distance nearer, so standing on the line does not make it flicker. */
const RELUCTANCE = 0.06;

const SIZE = new Vector3();
const COLUMN = new Vector3();
let farTown: Promise<Material> | undefined;

/** Lamps, pools and dust are never welded, but so few triangles that wide plots, m, cost less than many draws. */
const WIDE_PLOT = 160;

/** A batch whose pieces can be taken out again by plot. */
class Plots extends Batcher {
  constructor() {
    super(WIDE_PLOT);
  }

  /** Every piece that can be welded, by plot. The rest stays in the batch. */
  take(): FarPiece[][] {
    const plots = new Map<string, FarPiece[]>();
    for (const [key, list] of this.parts) {
      if (NEVER_WELDED.has(key)) continue;
      for (const [id, pieces] of byPlot(list)) {
        const plot = plots.get(id) ?? [];
        for (const geometry of pieces) plot.push({ key, geometry });
        plots.set(id, plot);
      }
      this.parts.delete(key);
    }
    return [...plots.values()];
  }
}

export class FadingBatcher extends Plots {
  private readonly small = new Plots();

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    if (!ALWAYS.has(key) && longestSide(source, matrix) <= SMALL) this.small.add(key, source, matrix, opts);
    else super.add(key, source, matrix, opts);
  }

  /** Like `build`, once the material for far plots has loaded. */
  async buildFading(parent: Object3D, materials: Record<MaterialKey, Material>): Promise<void> {
    const far = await (farTown ??= farTownMaterial());
    for (const plot of this.take()) parent.add(townPlot(plot, LARGE_STEPS, materials, far));
    for (const plot of this.small.take()) parent.add(townPlot(plot, SMALL_STEPS, materials, far, SMALL_REACH));
    for (const batch of [this, this.small]) batch.build(parent, materials, true);
  }
}

/** One plot: a mesh for each material near by, a single welded one from each step on, and nothing beyond `reach`. */
function townPlot(pieces: readonly FarPiece[], steps: readonly Step[], materials: Record<MaterialKey, Material>, far: Material, reach?: number): LOD {
  const lod = new LOD();
  lod.name = reach === undefined ? 'world:plot' : 'world:small pieces';
  const near = new Group();
  for (const key of new Set(pieces.map((p) => p.key))) {
    near.add(mergedMesh(key, pieces.filter((p) => p.key === key).map((p) => p.geometry), materials[key], true));
  }
  const welded = steps.map(({ weld, longer = 0 }) => weldedMesh(pieces.filter((p) => longest(p) > longer), weld, far));
  for (const { geometry } of pieces) geometry.dispose();
  lod.position.copy(welded[0].geometry.boundingSphere!.center);
  for (const level of [near, ...welded]) level.position.copy(lod.position).negate();
  lod.addLevel(near, 0);
  welded.forEach((mesh, i) => lod.addLevel(mesh, steps[i].from, RELUCTANCE));
  if (reach !== undefined) lod.addLevel(new Group(), reach, RELUCTANCE);
  return lod;
}

function weldedMesh(pieces: readonly FarPiece[], weld: number, material: Material): Mesh {
  const mesh = new Mesh(weldFar(pieces, weld), material);
  mesh.name = 'world:far town';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.geometry.computeBoundingSphere();
  return mesh;
}

function longest({ geometry }: FarPiece): number {
  geometry.boundingBox!.getSize(SIZE);
  return Math.max(SIZE.x, SIZE.y, SIZE.z);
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
