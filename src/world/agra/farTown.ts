// Every plot of town that is seen from a good way off, in one draw. Near by, each plot is drawn in full by its own
// switch (fading.ts); this follows those switches and shows the simple shape of each plot whose switch has moved on.
import { BatchedMesh, type BufferGeometry, type Camera, type LOD, type Material, type Scene, type WebGLRenderer } from 'three';

export interface FarPlot {
  readonly switch: LOD;
  /** The level of the switch that shows the first simple shape; those before it are drawn by the plot's own meshes. */
  readonly firstShape: number;
  /** The simple shape for that level and each one after; levels past the last show nothing. */
  readonly shapes: readonly BufferGeometry[];
}

export class FarTown extends BatchedMesh {
  /** For each plot, the stored shape of every simple level. */
  private readonly ids: number[][];
  private readonly items: number[];

  constructor(private readonly plots: readonly FarPlot[], material: Material) {
    const shapes = plots.flatMap((p) => p.shapes);
    super(plots.length, shapes.reduce((sum, g) => sum + g.getAttribute('position').count, 0), shapes.reduce((sum, g) => sum + g.index!.count, 0), material);
    this.name = 'world:far town';
    this.castShadow = this.receiveShadow = true;
    this.ids = plots.map((p) => p.shapes.map((shape) => this.addGeometry(shape)));
    this.items = this.ids.map(([first]) => this.addInstance(first));
    this.computeBoundingSphere();
    for (const shape of shapes) shape.dispose();
  }

  /** The renderer throws the switches before it draws anything, so shadow maps and picture agree. */
  override onBeforeRender(renderer: WebGLRenderer, scene: Scene, camera: Camera, geometry: BufferGeometry, material: Material): void {
    this.follow();
    // @ts-expect-error three's own method takes no group, which its types do not say
    super.onBeforeRender(renderer, scene, camera, geometry, material);
  }

  /** Shows each plot as its switch now stands. */
  follow(): void {
    this.plots.forEach((plot, i) => {
      const shape = this.ids[i][plot.switch.getCurrentLevel() - plot.firstShape];
      this.setVisibleAt(this.items[i], shape !== undefined);
      if (shape !== undefined && this.getGeometryIdAt(this.items[i]) !== shape) this.setGeometryIdAt(this.items[i], shape);
    });
  }
}
