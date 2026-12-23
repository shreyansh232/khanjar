// Cuts the city's static pieces into plots of ground and two layers of detail, so a street far off costs its masses
// only. Same `add` as the plain Batcher, so every existing maker (facades, props, chhatris) can draw into it.
import { Group, LOD, Matrix4, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Batcher, type PieceOptions } from '../batch';
import type { MaterialKey } from '../materials';

/** Side of a plot, metres. */
const PLOT = 40;
/** Pieces no longer than this in any direction are detail... */
const DETAIL_SIZE = 0.95;
/** ...and are not drawn beyond this distance from the middle of their plot. */
const DETAIL_RANGE = 88;
/** Openings read as holes from afar, so they stay whatever their size. */
const ALWAYS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dark', 'interior', 'glow']);

interface Plot {
  readonly centre: Vector3;
  readonly mass: Batcher;
  readonly detail: Batcher;
}

const AT = new Vector3();
const SIZE = new Vector3();
const COLUMN = new Vector3();

export class PlotBatcher extends Batcher {
  private readonly plots = new Map<string, Plot>();

  override add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    if (!source.boundingBox) source.computeBoundingBox();
    source.boundingBox!.getCenter(AT).applyMatrix4(matrix);
    const plot = this.plotAt(AT.x, AT.z);
    const fine = !ALWAYS.has(key) && longestSide(source, matrix) <= DETAIL_SIZE;
    (fine ? plot.detail : plot.mass).add(key, source, matrix, opts);
  }

  override build(parent: Object3D, materials: Record<MaterialKey, Material>, shadows: boolean): void {
    for (const { centre, mass, detail } of this.plots.values()) {
      const group = new Group();
      mass.build(group, materials, shadows);
      parent.add(group, detailLayer(centre, detail, materials, shadows));
    }
    this.plots.clear();
  }

  private plotAt(x: number, z: number): Plot {
    const [ix, iz] = [Math.floor(x / PLOT), Math.floor(z / PLOT)];
    const id = `${ix},${iz}`;
    let plot = this.plots.get(id);
    if (!plot) {
      plot = { centre: new Vector3((ix + 0.5) * PLOT, 4, (iz + 0.5) * PLOT), mass: new Batcher(), detail: new Batcher() };
      this.plots.set(id, plot);
    }
    return plot;
  }
}

function longestSide(source: BufferGeometry, matrix: Matrix4): number {
  source.boundingBox!.getSize(SIZE);
  return Math.max(...[0, 1, 2].map((i) => COLUMN.setFromMatrixColumn(matrix, i).length() * SIZE.getComponent(i)));
}

/** The small pieces of a plot, hung on a switch that the renderer throws by distance. */
function detailLayer(centre: Vector3, detail: Batcher, materials: Record<MaterialKey, Material>, shadows: boolean): LOD {
  const lod = new LOD();
  lod.position.copy(centre);
  const near = new Group();
  near.position.copy(centre).negate();
  detail.build(near, materials, shadows);
  lod.addLevel(near, 0);
  lod.addLevel(new Group(), DETAIL_RANGE);
  return lod;
}
