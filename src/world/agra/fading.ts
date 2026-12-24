// Distance fading on top of the plain Batcher (which merges by material and plot of ground). Each plot is cut into the
// shapes for its steps of distance: near by one for each material, then the same made plainer, then its part of the far
// town. Small pieces are simplified sooner and then not drawn at all. Same `add` as the Batcher, so every existing maker
// (facades, props, chhatris) can draw into it. Nothing here needs the page: a worker does it (town.worker.ts), and
// town.ts puts up what it cuts.
import { Box3, Sphere, Vector3, type BufferGeometry, type Matrix4 } from 'three';
import { Batcher, byPlot, mergedShape, type Merged, type PieceOptions, type Rest } from '../batch';
import type { MaterialKey } from '../materials';
import { drawFar, drawOwn, isPicture, NEVER_WELDED, plainer, type FarPiece, type PlainPiece } from './farPlot';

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

const SIZE = new Vector3();
const COLUMN = new Vector3();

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

  /** Everything that is drawn in steps, one plot after the other. */
  *cutPlots(): Generator<Plot> {
    yield* cutEach(this.take(), LARGE_STEPS);
    yield* cutEach(this.small.take(), SMALL_STEPS);
  }

  /** What is left after that. */
  override rest(): Rest {
    const [own, small] = [super.rest(), this.small.rest()];
    return { merged: [...own.merged, ...small.merged], plants: [...own.plants, ...small.plants] };
  }
}

/** Lets go of the pieces of each plot once it is cut: together they are the largest thing in the worker's memory. */
function* cutEach(plots: FarPiece[][], steps: Steps): Generator<Plot> {
  while (plots.length) yield cutPlot(plots.pop()!, steps);
}

/** A plot in the shapes of all its steps. */
export interface Plot {
  /** Its middle, and from how far off (m) each step is drawn: near, plain, each far one and, for small pieces, nothing. */
  readonly at: Vector3;
  readonly from: readonly number[];
  readonly near: readonly Merged[];
  /** For each of `near` the plainer shape; none where the full one stays, since it carries a picture. */
  readonly plain: readonly (BufferGeometry | null)[];
  readonly far: readonly BufferGeometry[];
}

/** Scenery nobody can reach: simple shapes only, corners nearer than `weld` metres joined. */
export class SceneryBatcher extends Plots {
  /** Everything painted into one shape, for what stands across the river. */
  painted(weld: number): BufferGeometry {
    return drawFar(this.plain(weld), weld);
  }

  /** One shape for each material, for land that begins at the city's edge. */
  byMaterial(weld: number): Merged[] {
    const pieces = this.plain(weld);
    const keys = [...new Set(pieces.map((p) => p.key))];
    return [...keys.map((key) => ({ key, shape: drawOwn(key, pieces.filter((p) => p.key === key)) })), ...this.rest().merged];
  }

  private plain(weld: number): PlainPiece[] {
    return this.take().flat().map((piece) => plainer(piece, weld));
  }
}

function cutPlot(pieces: readonly FarPiece[], { plain, far, reach }: Steps): Plot {
  const simple = pieces.map((p) => plainer(p, plain.weld));
  const keys = [...new Set(pieces.map((p) => p.key))];
  return {
    at: middleOf(pieces),
    from: [0, plain.from, ...far.map((s) => s.from), ...(reach === undefined ? [] : [reach])],
    near: keys.map((key) => ({ key, shape: mergedShape(key, pieces.filter((p) => p.key === key).map((p) => p.geometry)) })),
    plain: keys.map((key) => (isPicture(key) ? null : drawOwn(key, simple.filter((p) => p.key === key)))),
    far: far.map(({ weld, longer = 0 }) => drawFar(simple.filter((_, i) => longest(pieces[i]) > longer), weld)),
  };
}

function middleOf(pieces: readonly FarPiece[]): Vector3 {
  const box = new Box3();
  for (const { geometry } of pieces) box.union(geometry.boundingBox!);
  return box.getBoundingSphere(new Sphere()).center;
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
