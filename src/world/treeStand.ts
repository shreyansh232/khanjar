// All trees that share a material in one draw, whatever their kind. Each picks its own shape by its own distance from the
// camera and is left out by itself where it cannot be seen, in the picture and in every shadow map.
import { BatchedMesh, Float32BufferAttribute, Vector3, type BufferGeometry, type Camera, type Color, type Material, type Matrix4, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { letGoOfLooks } from './lean';

export interface Standing {
  /** The shape for each step of distance, nearest first. */
  readonly shapes: readonly BufferGeometry[];
  readonly matrix: Matrix4;
  readonly color: Color;
}

/** A tree goes back to the nearer shape only this share of the distance sooner, so standing on the line does not make it flicker. */
const RELUCTANCE = 0.08;
const EYE = new Vector3();

export class TreeStand extends BatchedMesh {
  private readonly places: Vector3[] = [];
  private readonly steps: number[] = [];
  /** For each tree, the stored shape of every step. */
  private readonly ids: number[][] = [];

  /** `from`: distance (m) at which each step begins, the first being 0. */
  constructor(trees: readonly Standing[], private readonly from: readonly number[], material: Material) {
    const sources = [...new Set(trees.flatMap((t) => t.shapes))];
    const shapes = sources.map(compact);
    const total = (count: (g: BufferGeometry) => number) => shapes.reduce((sum, g) => sum + count(g), 0);
    super(trees.length, total((g) => g.getAttribute('position').count), total((g) => g.index!.count), material);
    const stored = new Map(sources.map((source, i) => [source, this.addGeometry(shapes[i])]));
    for (const { shapes: own, matrix, color } of trees) {
      const ids = own.map((shape) => stored.get(shape)!);
      const tree = this.addInstance(ids[0]);
      this.setMatrixAt(tree, matrix);
      this.setColorAt(tree, color);
      this.places.push(new Vector3().setFromMatrixPosition(matrix));
      this.steps.push(0);
      this.ids.push(ids);
    }
    this.computeBoundingSphere();
    letGoOfLooks(this.geometry);
  }

  /** Shadow maps come through here without a scene and take the shapes the eye sees; the light baked at load (skyVolume.ts) has a flat camera and sees every tree in full. */
  override onBeforeRender(renderer: WebGLRenderer, scene: Scene | null, camera: Camera, geometry: BufferGeometry, material: Material): void {
    if (scene && (camera as PerspectiveCamera).isPerspectiveCamera) this.look(EYE.setFromMatrixPosition(camera.matrixWorld));
    // @ts-expect-error three's own method takes no group and ignores the scene, which its types do not say
    super.onBeforeRender(renderer, scene, camera, geometry, material);
  }

  /** Gives each tree the shape for its distance from `eye`. */
  look(eye: Vector3): void {
    for (let tree = 0; tree < this.places.length; tree++) {
      const step = stepAt(this.places[tree].distanceTo(eye), this.from, this.steps[tree]);
      if (step === this.steps[tree]) continue;
      this.steps[tree] = step;
      this.setGeometryIdAt(tree, this.ids[tree][step]);
    }
  }
}

/** The step for a distance, for a tree now at step `last`. */
export function stepAt(distance: number, from: readonly number[], last: number): number {
  let step = 0;
  while (step + 1 < from.length && distance >= from[step + 1] * (step < last ? 1 - RELUCTANCE : 1)) step++;
  return step;
}

/** The shape without the corners its triangles do not use. */
function compact(source: BufferGeometry): BufferGeometry {
  const old = source.index!.array;
  const kept = [...new Set(old)];
  const place = new Map(kept.map((from, to) => [from, to]));
  const out = source.clone();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const { itemSize } = attribute;
    const values = kept.flatMap((i) => Array.from({ length: itemSize }, (_, k) => attribute.getComponent(i, k)));
    out.setAttribute(name, new Float32BufferAttribute(values, itemSize));
  }
  return out.setIndex(Array.from(old, (i) => place.get(i)!));
}
