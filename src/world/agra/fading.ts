// Distance fading on top of the plain Batcher (which merges by material and plot of ground). Each plot hangs on switches
// the renderer throws by distance: near by a mesh for each material, then the same on plainer shapes, then its part of the
// far town (farTown.ts). Small
// pieces are simplified sooner and then not drawn at all. Same `add` as the Batcher, so every existing maker (facades,
// props, chhatris) can draw into it.
import { Box3, Group, InstancedMesh, LOD, Matrix4, Mesh, Sphere, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Batcher, byPlot, mergedMesh, type PieceOptions } from '../batch';
import { farTownMaterial, type MaterialKey } from '../materials';
import { NEVER_WELDED, weldFar, weldOwn, type FarPiece } from './farPlot';
import { FarTown, type FarPlot } from './farTown';

/** From how far off (m, to the middle of the plot) a plot is drawn more simply, how close together (m) corners must be to be joined, and which pieces stay. */
interface Step { readonly from: number; readonly weld: number; readonly longer?: number }
/** `plain` keeps each material; the `far` steps are painted into the far town; nothing is drawn beyond `reach`. */
interface Steps { readonly plain: Step; readonly far: readonly Step[]; readonly reach?: number }

/** Side of the plots, m: small, since the nearest corner of a plot decides how soon it may be simplified. */
const PLOT = 20;
/** Longest side of a small piece, m. */
const SMALL = 0.95;
/** A dressed edge is two centimetres wide, a pixel at the 12 m where the nearest plain shape can stand. */
const LARGE_STEPS: Steps = { plain: { from: 26, weld: 0.05 }, far: [{ from: 56, weld: 0.2 }, { from: 136, weld: 0.5, longer: 2.1 }] };
const SMALL_STEPS: Steps = { plain: { from: 24, weld: 0.05 }, far: [{ from: 32, weld: 0.08 }], reach: 56 };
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
      for (const [id, pieces] of byPlot(list, PLOT)) {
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
    const plots = [
      ...this.take().map((pieces) => townPlot(pieces, LARGE_STEPS, materials)), ...this.small.take().map((pieces) => townPlot(pieces, SMALL_STEPS, materials)),
    ];
    if (plots.length) parent.add(...plots.map((p) => p.switch), new FarTown(plots, far));
    for (const batch of [this, this.small]) batch.build(parent, materials, true);
  }
}

/** Scenery nobody can reach: simple shapes only, welded at `weld` metres, in one draw. */
export class SceneryBatcher extends Plots {
  buildSimple(parent: Object3D, weld: number, material: Material): void {
    const pieces = this.take().flat();
    const mesh = new Mesh(weldFar(pieces, weld), material);
    for (const { geometry } of pieces) geometry.dispose();
    parent.add(mesh);
  }
}

/** One plot: a mesh for each material near by, the same made plainer, then the simple shapes that the far town draws, and nothing beyond its reach. */
function townPlot(pieces: readonly FarPiece[], { plain, far, reach }: Steps, materials: Record<MaterialKey, Material>): FarPlot {
  const lod = new LOD();
  lod.name = reach === undefined ? 'world:plot' : 'world:small pieces';
  middleOf(pieces, lod.position);
  const [near, plainer] = [new Group(), new Group()];
  for (const group of [near, plainer]) group.position.copy(lod.position).negate();
  for (const key of new Set(pieces.map((p) => p.key))) {
    const own = pieces.filter((p) => p.key === key).map((p) => p.geometry);
    const mesh = mergedMesh(key, own, materials[key], true);
    near.add(mesh);
    plainer.add(plainMesh(mesh, weldOwn(key, own, plain.weld)));
  }
  lod.addLevel(near, 0);
  lod.addLevel(plainer, plain.from, RELUCTANCE);
  for (const from of [...far.map((s) => s.from), ...(reach === undefined ? [] : [reach])]) lod.addLevel(new Group(), from, RELUCTANCE);
  const shapes = far.map(({ weld, longer = 0 }) => weldFar(pieces.filter((p) => longest(p) > longer), weld));
  for (const { geometry } of pieces) geometry.dispose();
  return { switch: lod, firstShape: 2, shapes };
}

/** `mesh` with a plainer shape, or as it is if there is none. */
function plainMesh(mesh: Mesh, shape: BufferGeometry | null): Mesh {
  const plain = mesh.clone();
  if (shape) plain.geometry = shape;
  return plain;
}

function middleOf(pieces: readonly FarPiece[], target: Vector3): void {
  const box = new Box3();
  for (const { geometry } of pieces) box.union(geometry.boundingBox!);
  target.copy(box.getBoundingSphere(new Sphere()).center);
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
