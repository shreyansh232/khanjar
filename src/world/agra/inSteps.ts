// The still things that are drawn in steps of distance: plots of town, beds of low plants, crops, herds. There are more than
// a thousand, most of them too far off to show anything of their own, and the renderer visits every object of the scene
// each frame. So they are entries in one list instead, and it comes upon only what is shown now.
import { Group, InstancedMesh, LOD, Vector3, type Camera, type Mesh, type Object3D, type PerspectiveCamera } from 'three';
import { isSent } from '../lean';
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
/** Looks that pass before anything is sent ahead: the first ones have enough to do with what is in view. */
const SETTLED = 120;
/** Corners sent ahead a frame, about a third of a megabyte; a single larger shape still goes whole. */
const AHEAD = 10_000;

/** Has three visit the mesh wherever it stands, and draw nothing of it; or puts it back as it was. */
function hold(mesh: Mesh, held: boolean): void {
  mesh.frustumCulled = !held;
  mesh.geometry.setDrawRange(0, held ? 0 : Infinity);
}

/** Three calls `update` of any LOD when it comes to it, right before it goes on to the children. */
export class InSteps extends LOD {
  private readonly steps: number[];
  /** Shapes the graphics card may not have yet, the next one last, and those it is given in this frame. */
  private unsent: Mesh[] | null = null;
  private sending: Mesh[] = [];
  private looks = 0;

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

  /** All that is ever shown, at whatever distance, for whoever prepares materials before they are first seen. */
  get every(): readonly Object3D[] {
    return this.things.flatMap(({ shown }) => shown.flat());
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
    if (changed || this.sending.length) this.children = this.shown();
    // The light is worked out at the start by a flat camera from high above: no place to begin from.
    if ((camera as PerspectiveCamera).isPerspectiveCamera && ++this.looks > SETTLED) this.sendAhead();
  }

  /**
   * Hands a few shapes that nobody has seen yet to the graphics card, nearest first, so that a quarter does not stutter
   * when he first gets there. They count as shown for one frame, with nothing of them drawn.
   */
  private sendAhead(): void {
    for (const mesh of this.sending) hold(mesh, false);
    this.sending = [];
    this.unsent ??= this.byDistance();
    if (!this.unsent.length) return;
    const about = new Set(this.children.map((o) => (o as Mesh).geometry));
    let corners = 0;
    for (let left = this.unsent.length; left > 0 && corners < AHEAD; left--) {
      const mesh = this.unsent.pop()!;
      if (isSent(mesh.geometry)) continue;
      if (about.has(mesh.geometry)) {
        this.unsent.unshift(mesh); // round him but not in view so far: he may turn to it, or leave it unseen
        continue;
      }
      hold(mesh, true);
      this.sending.push(mesh);
      corners += mesh.geometry.getAttribute('position').count;
    }
    this.children.push(...this.sending);
  }

  /** Every shape of its own, the nearest last. Beds and herds are copies of a few shapes that are there from the start. */
  private byDistance(): Mesh[] {
    const away = ({ at }: Stepped): number => at.distanceToSquared(EYE);
    return [...this.things].sort((a, b) => away(b) - away(a)).flatMap(({ shown }) => shown.flat() as Mesh[])
      .filter((mesh) => !(mesh instanceof InstancedMesh));
  }

  private shown(): Object3D[] {
    return this.things.flatMap(({ shown }, i) => shown[this.steps[i]] ?? []);
  }
}

/** `mesh` shown only within `range` metres of its own middle. */
export function within(range: number, mesh: Mesh): Stepped {
  const sphere = mesh instanceof InstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere;
  if (!sphere) throw new Error(`${mesh.name || 'a mesh'} needs its bounding sphere to be shown within a range`);
  return { at: sphere.center.clone(), from: [0, range], shown: [[mesh]] };
}
