// Every plot of town that is seen from a good way off, in one draw. Near by, each plot is drawn in full by its own
// meshes (fading.ts); this follows the plots' steps of distance and shows the simple shape of each that has moved on.
import { BatchedMesh, Float16BufferAttribute, Sphere, type BufferGeometry, type Camera, type Material, type Scene, type WebGLRenderer } from 'three';
import { letGoOfAll } from '../lean';

const SPHERE = new Sphere();

export interface FarPlot {
  /** The step that shows the first simple shape; those before it are drawn by the plot's own meshes. */
  readonly firstShape: number;
  /** The simple shape for that step and each one after; steps past the last show nothing. */
  readonly shapes: readonly BufferGeometry[];
}

export class FarTown extends BatchedMesh {
  /** For each plot, the stored shape of every simple step. */
  private readonly ids: number[][];
  private readonly items: number[];
  private readonly firstShapes: readonly number[];

  /** Copies the shapes of all `plots`, and keeps none of the originals. `stepOf` tells at which step a plot is drawn now. */
  constructor(plots: readonly FarPlot[], private readonly stepOf: (plot: number) => number, material: Material) {
    const shapes = plots.flatMap((p) => p.shapes);
    super(plots.length, shapes.reduce((sum, g) => sum + g.getAttribute('position').count, 0), shapes.reduce((sum, g) => sum + g.index!.count, 0), material);
    this.name = 'world:far town';
    this.castShadow = this.receiveShadow = true;
    this.firstShapes = plots.map((p) => p.firstShape);
    this.ids = plots.map((p) => p.shapes.map((shape) => this.addGeometry(shape)));
    this.items = this.ids.map(([first]) => this.addInstance(first));
    this.computeBoundingSphere();
    for (const id of this.ids.flat()) this.getBoundingSphereAt(id, SPHERE); // or three would measure a shape when it is first shown, too late by then
    // Three copies the half floats of the colours as they are, but marks the copy as plain whole numbers.
    this.geometry.setAttribute('color', new Float16BufferAttribute(this.geometry.getAttribute('color').array as Uint16Array, 4));
    letGoOfAll(this.geometry);
    for (const shape of shapes) shape.dispose();
  }

  /** Every step is worked out before anything is drawn, so shadow maps and picture agree. */
  override onBeforeRender(renderer: WebGLRenderer, scene: Scene, camera: Camera, geometry: BufferGeometry, material: Material): void {
    this.follow();
    // @ts-expect-error three's own method takes no group, which its types do not say
    super.onBeforeRender(renderer, scene, camera, geometry, material);
  }

  /** Shows each plot at its step. */
  follow(): void {
    this.firstShapes.forEach((firstShape, i) => {
      const shape = this.ids[i][this.stepOf(i) - firstShape];
      this.setVisibleAt(this.items[i], shape !== undefined);
      if (shape !== undefined && this.getGeometryIdAt(this.items[i]) !== shape) this.setGeometryIdAt(this.items[i], shape);
    });
  }
}
