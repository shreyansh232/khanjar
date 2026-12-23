// The still things that are drawn in steps of distance: plots of town, beds of low plants, crops, herds. There are more than
// a thousand, most of them too far off to show anything of their own, and the renderer visits every object of the scene
// each frame. So they are entries in one list instead, and it comes upon only what is shown now.
import { Group, LOD, Vector3, type Camera, type Object3D } from 'three';
import { stepAt } from '../treeStand';

export interface Stepped {
  /** Where its distance is measured to. */
  readonly at: Vector3;
  /** Distance (m) at which each step begins, the first being 0. */
  readonly from: readonly number[];
  /** What is drawn at each step, placed in the world; nothing at steps past the last. */
  readonly shown: readonly (readonly Object3D[])[];
}

const EYE = new Vector3();

/** Three calls `update` of any LOD when it comes to it, right before it goes on to the children. */
export class InSteps extends LOD {
  private readonly steps: number[];

  constructor(private readonly things: readonly Stepped[], name: string) {
    super();
    this.name = name;
    this.steps = things.map(() => 0);
    for (const thing of things) for (const o of thing.shown.flat()) o.updateMatrixWorld(true);
    this.children = this.shown();
    // Whoever reads the scenery itself (player/lensGrid.ts) finds the full shapes in the first level, as in any LOD.
    const near = new Group();
    near.children = [...this.children];
    this.levels.push({ object: near, distance: 0, hysteresis: 0 });
  }

  /** The step at which one of the things is drawn now. */
  stepOf(thing: number): number {
    return this.steps[thing];
  }

  override update(camera: Camera): void {
    EYE.setFromMatrixPosition(camera.matrixWorld);
    let changed = false;
    this.things.forEach(({ at, from }, i) => {
      const step = stepAt(at.distanceTo(EYE), from, this.steps[i]);
      if (step === this.steps[i]) return;
      this.steps[i] = step;
      changed = true;
    });
    if (changed) this.children = this.shown();
  }

  private shown(): Object3D[] {
    return this.things.flatMap(({ shown }, i) => shown[this.steps[i]] ?? []);
  }
}
