// Draws everything once behind the title page, a little at a time, and throws the pictures away. The first drawing of
// a thing is the slow one: its shaders are compiled, first by the browser and then once more by the graphics card for
// the kind of picture they draw into, and its shape goes up. Whatever is not drawn here does that in the middle of play.
import {
  BackSide, DoubleSide, FrontSide, MeshDepthMaterial, RGBADepthPacking, Scene, type Camera, type Light, type LOD, type Mesh, type MeshStandardMaterial,
  type Object3D, type WebGLProgram, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { breath, inPieces } from './frames';

/** Shapes drawn together once their shaders are known: every drawing walks the whole scene, but too many new shapes at once take too long. */
const TOGETHER = 8;

/** Where the rehearsal draws. It may be tiny, but has to be of the picture's kind. */
type Nowhere = WebGLRenderTarget;
type Progress = (share: number) => void;

/** Has the shaders of every shape in `scene` compiled, and those of its shadow. The browser works on many at once, where drawing would wait for each in turn. */
export async function compileAll(renderer: WebGLRenderer, scene: Scene, camera: Camera, nowhere: Nowhere, progress: Progress): Promise<{ dispose(): void }> {
  const shapes: Mesh[] = [];
  scene.traverse((o) => { if (isShape(o)) shapes.push(o); });
  const shadows = shadowScene(scene);
  const compiling: Promise<unknown>[] = [];
  let compiled = 0;
  await inPieces(shapes, (shape) => {
    renderer.setRenderTarget(nowhere);
    compiling.push(renderer.compileAsync(shape, camera, scene).then(() => progress(++compiled / shapes.length)));
    if (casts(shape)) compiling.push(shadows.compile(renderer, shape, camera));
    renderer.setRenderTarget(null);
  });
  await Promise.all(compiling);
  return shadows;
}

/** Draws every shape in `scene`, hidden ones too, a few at a time. Nothing else may draw or change the scene until it is done. */
export async function drawAll(renderer: WebGLRenderer, scene: Scene, camera: Camera, nowhere: Nowhere, progress: Progress): Promise<void> {
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  const { shapes, restore } = clearStage(scene, camera);
  scene.matrixWorldAutoUpdate = false;
  try {
    const turns = inTurns(renderer, shapes);
    let drawn = 0;
    await inPieces(turns, async (turn) => {
      for (const shape of turn) shape.layers.mask = camera.layers.mask;
      renderer.setRenderTarget(nowhere);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      for (const shape of turn) shape.layers.mask = 0;
      await cardIdle(renderer);
      progress(++drawn / turns.length);
    });
  } finally {
    scene.matrixWorldAutoUpdate = true;
    restore();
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
    /** Not before three has drawn its own: a shader goes with the last material that uses it. */
    dispose(): void {
      for (const material of made) material.dispose();
    },
  };
}
const SHADOW_SIDE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide } as const;

/** Whatever brings a new shader alone, since the card compiles it at the first drawing; after that the rest, some at a time. */
function inTurns(renderer: WebGLRenderer, shapes: readonly Mesh[]): Mesh[][] {
  const known = new Set<WebGLProgram | undefined>();
  const alone: Mesh[][] = [];
  const rest: Mesh[] = [];
  for (const shape of shapes) {
    const material = [shape.material].flat()[0];
    const program = (renderer.properties.get(material) as { currentProgram?: WebGLProgram }).currentProgram;
    if (known.has(program)) rest.push(shape);
    else alone.push([shape]);
    known.add(program);
  }
  for (let i = 0; i < rest.length; i += TOGETHER) alone.push(rest.slice(i, i + TOGETHER));
  return alone;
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
