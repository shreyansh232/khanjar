// Draws everything once behind the title page, a little at a time, and throws the pictures away. The first drawing of
// a thing is the slow one: its shaders are compiled, first by the browser and then once more by the graphics card for
// the kind of picture they draw into, and its shape goes up. Whatever is not drawn here does that in the middle of play.
import {
  BackSide, DoubleSide, FrontSide, MeshDepthMaterial, RGBADepthPacking, Scene, type Camera, type Light, type LOD, type Mesh, type MeshStandardMaterial,
  type Object3D, type WebGLProgram, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { breath, inPieces, nextFrame } from './frames';

/** Shapes drawn together once their shaders are known: every drawing walks the whole scene, but too many new shapes at once take too long. */
const TOGETHER = 8;

/** Where the rehearsal draws. It may be tiny, but has to be of the picture's kind. */
type Nowhere = WebGLRenderTarget;
type Progress = (share: number) => void;

/** The shaders of a scene on their way. The browser works on many at once, where drawing would wait for each in turn. */
export class Compiling {
  private readonly ready = new Map<Mesh, Promise<unknown>>();
  private readonly shadows: ReturnType<typeof shadowScene>;
  private readonly programs = new Set<WebGLProgram | undefined>();
  private finished = 0;

  /** Every light has to be in `scene` by now: how many there are is compiled into every shader. */
  constructor(
    private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly camera: Camera, private readonly nowhere: Nowhere,
    private readonly progress: Progress = () => undefined,
  ) {
    this.shadows = shadowScene(scene);
  }

  /** Sets out with every shape that has come into the scene since the last time, and its shadow. */
  async addAll(): Promise<void> {
    const shapes: Mesh[] = [];
    this.scene.traverse((o) => { if (isShape(o) && !this.ready.has(o)) shapes.push(o); });
    await inPieces(shapes, (shape) => this.add(shape));
  }

  /** Resolves once the shaders of `shape` are there. */
  of(shape: Mesh): Promise<unknown> {
    return this.ready.get(shape) ?? Promise.resolve();
  }

  /** Not before three has drawn everything: a shader goes with the last material that uses it. */
  dispose(): void {
    this.shadows.dispose();
  }

  private add(shape: Mesh): void {
    this.renderer.setRenderTarget(this.nowhere);
    const own = this.renderer.compileAsync(shape, this.camera, this.scene);
    const both = Promise.all([own, casts(shape) && this.shadows.compile(this.renderer, shape, this.camera)]);
    this.renderer.setRenderTarget(null);
    this.ready.set(shape, both);
    const program = programOf(this.renderer, shape);
    if (this.programs.has(program)) return void both.catch(() => undefined); // whoever draws the shape hears of it
    this.programs.add(program);
    both.then(() => this.progress(++this.finished / this.programs.size)).catch(() => undefined);
  }
}

/**
 * Draws every shape in `scene`, hidden ones too, a few at a time, whichever has its shaders first: the graphics card has
 * its own long work with each of them, and does it while the rest are still compiled. Nothing else may draw or change the scene until it is done.
 */
export async function drawAll(
  renderer: WebGLRenderer, scene: Scene, camera: Camera, nowhere: Nowhere, compiling: Compiling, progress: Progress,
): Promise<void> {
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  const { shapes, restore } = clearStage(scene, camera);
  scene.matrixWorldAutoUpdate = false;
  try {
    const { alone, rest } = inTurns(renderer, shapes);
    let drawn = 0;
    const draw = async (turn: readonly Mesh[]): Promise<void> => {
      for (const shape of turn) shape.layers.mask = camera.layers.mask;
      renderer.setRenderTarget(nowhere);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      for (const shape of turn) shape.layers.mask = 0;
      await cardIdle(renderer);
      progress(++drawn / (alone.length + rest.length));
    };
    for await (const shape of asTheyCome(alone, compiling)) {
      await nextFrame();
      await draw([shape]);
    }
    await inPieces(rest, draw);
  } finally {
    scene.matrixWorldAutoUpdate = true;
    restore();
  }
}

async function* asTheyCome(shapes: readonly Mesh[], compiling: Compiling): AsyncGenerator<Mesh> {
  const waiting = new Map(shapes.map((shape) => [shape, compiling.of(shape).then(() => shape)]));
  while (waiting.size) {
    const next = await Promise.race(waiting.values());
    waiting.delete(next);
    yield next;
  }
}

/** Resolves once the graphics card has finished everything it has been given so far. */
export async function cardIdle(renderer: WebGLRenderer): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return; // the context is lost
  gl.flush();
  do await breath(); while (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED);
  gl.deleteSync(fence);
}

/**
 * Compiles the shaders shadows are drawn with. Three makes those materials for itself, at the first drawing, where nobody
 * can have them compiled ahead. These are the same ones (WebGLShadowMap.getDepthMaterial), and three finds the shaders ready.
 */
function shadowScene(scene: Scene) {
  // It draws them without the scene, so without fog, but by the same number of lights.
  const lights = new Scene();
  scene.traverseVisible((o) => { if ((o as Light).isLight) lights.children.push(o); }); // borrowed, not re-parented
  const made: MeshDepthMaterial[] = [];
  return {
    compile(renderer: WebGLRenderer, shape: Mesh, camera: Camera): Promise<unknown> {
      const { material } = shape;
      const { map, alphaMap, alphaTest, side, shadowSide } = [material].flat()[0] as MeshStandardMaterial;
      shape.material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaMap, alphaTest, side: shadowSide ?? SHADOW_SIDE[side] });
      made.push(shape.material as MeshDepthMaterial);
      try {
        return renderer.compileAsync(shape, camera, lights);
      } finally {
        shape.material = material;
      }
    },
    dispose(): void {
      for (const material of made) material.dispose();
    },
  };
}
const SHADOW_SIDE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide } as const;

/** The shader three has found for a shape. */
function programOf(renderer: WebGLRenderer, shape: Mesh): WebGLProgram | undefined {
  return (renderer.properties.get([shape.material].flat()[0]) as { currentProgram?: WebGLProgram }).currentProgram;
}

/** Whatever brings a new shader goes alone, since the card has long work with it; the others go some at a time. */
function inTurns(renderer: WebGLRenderer, shapes: readonly Mesh[]): { alone: Mesh[]; rest: Mesh[][] } {
  const known = new Set<WebGLProgram | undefined>();
  const [alone, others]: [Mesh[], Mesh[]] = [[], []];
  for (const shape of shapes) {
    const program = programOf(renderer, shape);
    (known.has(program) ? others : alone).push(shape);
    known.add(program);
  }
  return { alone, rest: Array.from({ length: Math.ceil(others.length / TOGETHER) }, (_, i) => others.slice(i * TOGETHER, (i + 1) * TOGETHER)) };
}

/**
 * Takes every shape off the camera's layers and opens whatever is hidden, so that a few shapes at a time can be shown.
 * Lights stay exactly as they are: their number is compiled into every shader.
 */
function clearStage(scene: Scene, camera: Camera): { shapes: Mesh[]; restore: () => void } {
  const undo: (() => void)[] = [];
  const shapes: Mesh[] = [];
  scene.traverse((o) => {
    if ((o as LOD).isLOD) freeze(o as LOD, camera, undo);
    if (!o.visible && !holdsLight(o)) {
      o.visible = true;
      undo.push(() => { o.visible = false; });
    }
    if (!isShape(o)) return;
    const { frustumCulled, castShadow } = o;
    const { mask } = o.layers;
    shapes.push(o);
    o.frustumCulled = false;
    o.castShadow = casts(o);
    o.layers.mask = 0;
    undo.push(() => {
      Object.assign(o, { frustumCulled, castShadow });
      o.layers.mask = mask;
    });
  });
  return { shapes, restore: () => undo.forEach((step) => step()) };
}

/** Has it show what belongs to where the camera is, and then keep still: drawing would let it choose again, and hide the rest. */
function freeze(lod: LOD, camera: Camera, undo: (() => void)[]): void {
  lod.update(camera);
  lod.autoUpdate = false;
  undo.push(() => { lod.autoUpdate = true; });
}

/** Whether it ever casts a shadow: people do so only near the camera (characters/onStage.ts). */
function casts(shape: Mesh): boolean {
  return shape.castShadow || Boolean((shape as Mesh & { isSkinnedMesh?: true }).isSkinnedMesh);
}

function isShape(o: Object3D): o is Mesh {
  const kind = o as Mesh & { isPoints?: true; isLine?: true; isSprite?: true };
  return Boolean(kind.isMesh || kind.isPoints || kind.isLine || kind.isSprite);
}

function holdsLight(o: Object3D): boolean {
  let found = false;
  o.traverse((part) => { found ||= Boolean((part as Light).isLight); });
  return found;
}
