// Collects many small transformed pieces per material and merges them into one mesh per material and plot of
// ground, so a street costs a few dozen draw calls and whatever is out of sight costs nothing.
import {
  BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Mesh, Quaternion, Vector3, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NO_SHADOW, type MaterialKey } from './materials';

const WHITE = new Color(1, 1, 1);
const CENTRE = new Vector3();
/** Side of a plot, metres: big enough to merge well, small enough to leave out what the camera or the sun cannot see. */
const PLOT = 40;
const KEEP = new Set(['position', 'normal', 'uv']);

export interface PieceOptions {
  color?: Color;
  /** Replace UVs with a box projection in metres, so textures keep real-world scale. */
  worldUV?: boolean;
  /** Multiplies colour by height: 0 = none, 1 = strong grime toward the ground. */
  grime?: number;
}

export class Batcher {
  private readonly parts = new Map<MaterialKey, BufferGeometry[]>();

  add(key: MaterialKey, source: BufferGeometry, matrix: Matrix4, opts: PieceOptions = {}): void {
    const geom = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(geom.attributes)) if (!KEEP.has(name)) geom.deleteAttribute(name);
    geom.applyMatrix4(matrix);
    if (opts.worldUV || !geom.getAttribute('uv')) boxProjectUV(geom);
    paint(geom, opts.color ?? WHITE, opts.grime ?? 0);
    const list = this.parts.get(key) ?? [];
    list.push(geom);
    this.parts.set(key, list);
  }

  /** Merges everything into meshes under `parent`. `shadows: false` suits distant scenery. */
  build(parent: Object3D, materials: Record<MaterialKey, Material>, shadows: boolean): void {
    for (const [key, list] of this.parts) {
      for (const plot of byPlot(list)) {
        const merged = mergeGeometries(plot);
        if (!merged) throw new Error(`Could not merge geometry for ${key}`);
        const mesh = new Mesh(merged, materials[key]);
        mesh.name = `world:${key}`;
        mesh.castShadow = shadows && !NO_SHADOW.has(key);
        mesh.receiveShadow = shadows;
        mesh.matrixAutoUpdate = false;
        parent.add(mesh);
      }
      for (const g of list) g.dispose();
    }
    this.parts.clear();
  }
}

/** Pieces grouped by the plot their middle stands on. */
function byPlot(pieces: BufferGeometry[]): BufferGeometry[][] {
  const plots = new Map<string, BufferGeometry[]>();
  for (const g of pieces) {
    g.computeBoundingBox();
    g.boundingBox?.getCenter(CENTRE);
    const id = `${Math.floor(CENTRE.x / PLOT)},${Math.floor(CENTRE.z / PLOT)}`;
    const plot = plots.get(id);
    if (plot) plot.push(g);
    else plots.set(id, [g]);
  }
  return [...plots.values()];
}

/** Translation, Y rotation and scale in one matrix (the common case for props). */
export function place(x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(0, ry, 0)),
    new Vector3(sx, sy, sz),
  );
}

function boxProjectUV(geom: BufferGeometry): void {
  const pos = geom.getAttribute('position');
  const nor = geom.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    const [u, v] = ay >= ax && ay >= az
      ? [pos.getX(i), pos.getZ(i)]
      : ax >= az ? [pos.getZ(i), pos.getY(i)] : [pos.getX(i), pos.getY(i)];
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geom.setAttribute('uv', new BufferAttribute(uv, 2));
}

function paint(geom: BufferGeometry, color: Color, grime: number): void {
  const pos = geom.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // Dust and damp collect low on walls: darken toward the ground.
    const g = 1 - grime * Math.max(0, 1 - pos.getY(i) / 2.5) * 0.45;
    colors[i * 3] = color.r * g;
    colors[i * 3 + 1] = color.g * g;
    colors[i * 3 + 2] = color.b * g;
  }
  geom.setAttribute('color', new BufferAttribute(colors, 3));
}
