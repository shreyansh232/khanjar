// Collects many small transformed pieces per material and merges them into one shape per material and plot of
// ground, so a street costs a few dozen draw calls and whatever is out of sight costs nothing. A worker runs this as well
// (town.worker.ts), so nothing here may need materials or meshes: those are in meshes.ts.
import {
  BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3, type Box3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dressedBox } from './box';
import { packed } from './lean';
import type { MaterialKey } from './materials';
import { isOpening, measureOpening } from './openings';
import type { Plant } from './plants';
import { UNIT_BOX } from './shapes';

const WHITE = new Color(1, 1, 1);
const CENTRE = new Vector3();
const [A, N, P] = [new Vector3(), new Vector3(), new Vector3()];
/** Side of a plot, metres: big enough to merge well, small enough to leave out what the camera or the sun cannot see. */
const PLOT = 40;
/** Materials whose texture is measured in metres, whatever UVs a shape brings; and those with a grain to follow. */
const PICTURES: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['jali', 'carpet', 'dust', 'glow', 'dark', 'interior']);
const GRAINED: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['wood', 'timber']);
const KEEP = new Set(['position', 'normal', 'uv']);

/** Whether a material has a grain that runs along each piece. */
export const isGrained = (key: MaterialKey): boolean => GRAINED.has(key);

export interface PieceOptions {
  color?: Color;
  /** Replace UVs with a box projection in metres, so textures keep real-world scale. */
  worldUV?: boolean;
  /** Keep the shape's UVs, which are already in metres. */
  ownUV?: boolean;
  /** Multiplies colour by height: 0 = none, 1 = strong grime toward the ground. */
  grime?: number;
}

export class Batcher {
  protected readonly parts = new Map<MaterialKey, BufferGeometry[]>();
  private readonly plants: Plant[] = [];

  /** `plot`: far scenery wants bigger plots, since most of it is in view at once. */
  constructor(private readonly plot = PLOT) {}

  add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    const metric = !PICTURES.has(key);
    const geom = metric && source === UNIT_BOX ? dressed(matrix) : unshared(source).applyMatrix4(matrix);
    if ((key === 'dark' || key === 'interior') && isOpening(geom)) {
      measureOpening(geom);
      this.keep('opening', geom);
      return;
    }
    if (!opts.ownUV && (metric || opts.worldUV || !geom.getAttribute('uv'))) boxProjectUV(geom, GRAINED.has(key));
    paint(geom, opts.color ?? WHITE, opts.grime ?? 0);
    this.keep(key, geom);
  }

  private keep(key: MaterialKey, geom: BufferGeometry): void {
    if (!geom.index) geom.setIndex(Array.from({ length: geom.getAttribute('position').count }, (_, i) => i));
    const list = this.parts.get(key) ?? [];
    list.push(geom);
    this.parts.set(key, list);
  }

  /** Something that grows: drawn as an instance beside the merged pieces. */
  plant(plant: Plant): void {
    this.plants.push(plant);
  }

  /** Everything in it, merged by material and plot, which leaves the batch empty. meshes.ts puts it up. */
  rest(): Rest {
    const merged = [...this.parts].flatMap(([key, list]) => [...byPlot(list, this.plot).values()].map((plot) => ({ key, shape: mergedShape(key, plot) })));
    this.parts.clear();
    return { merged, plants: this.plants.splice(0) };
  }
}

/** Draws nothing: for whoever only wants what a maker makes solid. */
export class NoBatch extends Batcher {
  override add(): void {}
  override plant(): void {}
}

/** Many pieces of one material as one shape. */
export interface Merged {
  readonly key: MaterialKey;
  readonly shape: BufferGeometry;
}

/** What looks the same from everywhere. */
export interface Rest {
  readonly merged: readonly Merged[];
  readonly plants: readonly Plant[];
}

export function mergedShape(key: MaterialKey, pieces: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(pieces);
  if (!merged) throw new Error(`Could not merge geometry for ${key}`);
  return packed(merged);
}

/** A copy with only the attributes the batch keeps, and no corner shared between triangles that face apart. */
function unshared(source: BufferGeometry): BufferGeometry {
  const geom = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(geom.attributes)) if (!KEEP.has(name)) geom.deleteAttribute(name);
  return geom;
}

/** The unit box under `matrix`, with its edges dressed at their real size. */
function dressed(matrix: Matrix4): BufferGeometry {
  const size = new Vector3().setFromMatrixScale(matrix);
  const unscaled = matrix.clone().scale(new Vector3(1 / size.x, 1 / size.y, 1 / size.z));
  return dressedBox(size.x, size.y, size.z).applyMatrix4(unscaled);
}

/** Pieces grouped by the plot their middle stands on, `side` metres square. */
export function byPlot(pieces: readonly BufferGeometry[], side = PLOT): Map<string, BufferGeometry[]> {
  const plots = new Map<string, BufferGeometry[]>();
  for (const g of pieces) {
    g.computeBoundingBox();
    g.boundingBox?.getCenter(CENTRE);
    const id = `${Math.floor(CENTRE.x / side)},${Math.floor(CENTRE.z / side)}`;
    const plot = plots.get(id);
    if (plot) plot.push(g);
    else plots.set(id, [g]);
  }
  return plots;
}

/** Translation, Y rotation and scale in one matrix (the common case for props). */
export function place(x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(0, ry, 0)),
    new Vector3(sx, sy, sz),
  );
}

/**
 * Lays the texture on each triangle along the axis it faces, in metres. With `grain`, the texture's u runs along the
 * piece's longest side, as a carpenter would saw it, and each piece is cut from another part of the board.
 */
export function boxProjectUV(geom: BufferGeometry, grain: boolean): void {
  const pos = geom.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  geom.computeBoundingBox();
  const { min, max } = geom.boundingBox as Box3;
  const along = grain ? grainOf([min.toArray(), max.toArray()], pos.getX(0), pos.getZ(0)) : null;
  const lay = (i: number, facing: Vector3): void => layUV(uv, i, pos.getX(i), pos.getY(i), pos.getZ(i), facing.x, facing.y, facing.z, along);
  if (geom.index) {
    const nor = geom.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) lay(i, N.fromBufferAttribute(nor, i));
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      A.fromBufferAttribute(pos, i);
      N.fromBufferAttribute(pos, i + 1).sub(A).cross(P.fromBufferAttribute(pos, i + 2).sub(A));
      for (let k = 0; k < 3; k++) lay(i + k, N);
    }
  }
  geom.setAttribute('uv', new BufferAttribute(uv, 2));
}

/** How the grain of a piece runs: along which axis, and from which part of the board it was cut. */
export interface Grain { readonly axis: number; readonly shift: number }

/** The grain of a piece with these bounds, one corner of which stands at `x`, `z`. */
export function grainOf([min, max]: readonly [readonly number[], readonly number[]], x: number, z: number): Grain {
  const [w, h, d] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return { axis: w >= h && w >= d ? 0 : h >= d ? 1 : 2, shift: x * 1.37 + z * 2.11 };
}

/** Writes corner `i` of `uv` for a corner at x, y, z on a face that looks along nx, ny, nz. */
export function layUV(uv: Float32Array, i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, grain: Grain | null): void {
  const [ax, ay, az] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
  const flat = ay >= ax && ay >= az;
  const [u, v, vAxis] = flat ? [x, z, 2] : ax >= az ? [z, y, 1] : [x, y, 1];
  const turned = grain?.axis === vAxis;
  const shift = grain?.shift ?? 0;
  uv[i * 2] = (turned ? v : u) + shift;
  uv[i * 2 + 1] = (turned ? u : v) + shift;
}

function paint(geom: BufferGeometry, color: Color, grime: number): void {
  const pos = geom.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // Dust and damp collect low on walls: darken toward the ground (the surface shader adds the stains).
    const g = 1 - grime * Math.max(0, 1 - pos.getY(i) / 2.5) * 0.45;
    colors[i * 3] = color.r * g;
    colors[i * 3 + 1] = color.g * g;
    colors[i * 3 + 2] = color.b * g;
  }
  geom.setAttribute('color', new BufferAttribute(colors, 3));
}
