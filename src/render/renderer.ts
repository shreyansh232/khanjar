// WebGL renderer: ACES filmic tone mapping, sRGB output, soft sun shadows that
// follow the camera, and an environment map baked once from the sky.
import {
  ACESFilmicToneMapping, Matrix4, Mesh, PCFSoftShadowMap, PMREMGenerator, SRGBColorSpace, Scene, Vector3, WebGLRenderer,
  type DirectionalLight, type Object3D, type PerspectiveCamera,
} from 'three';
import type { Renderer } from '../core/types';
import { SKY_NAME, SUN_DIRECTION, SUN_NAME } from './atmosphere';

const MAX_PIXEL_RATIO = 1.5;
/** Distance from the shadow focus point to the sun's shadow camera. */
const SUN_DISTANCE = 110;
/** How far ahead of the camera the shadowed area is centred. */
const SHADOW_LEAD = 14;
/** Rotation into the sun's view space (and back), for texel snapping. */
const LIGHT_BASIS = new Matrix4().lookAt(SUN_DIRECTION, new Vector3(), new Vector3(0, 1, 0));
const LIGHT_INVERSE = LIGHT_BASIS.clone().invert();

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.7;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  let environmentReady = false;
  const focus = new Vector3();
  const forward = new Vector3();

  return {
    renderer,
    render(scene, camera) {
      if (!environmentReady) environmentReady = bakeEnvironment(renderer, scene);
      scene.getObjectByName(SKY_NAME)?.position.copy(camera.position);
      const sun = scene.getObjectByName(SUN_NAME) as DirectionalLight | undefined;
      if (sun) followCamera(sun, camera, focus, forward);
      renderer.render(scene, camera);
    },
    resize: (w, h) => renderer.setSize(w, h, false),
  };
}

/** Renders the sky into a prefiltered environment map for image-based lighting. */
function bakeEnvironment(renderer: WebGLRenderer, scene: Scene): boolean {
  const sky = scene.getObjectByName(SKY_NAME) as Mesh | undefined;
  if (!sky) return false;
  const skyScene = new Scene();
  skyScene.add(new Mesh(sky.geometry, sky.material));
  skyScene.children[0].scale.setScalar(100);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyScene, 0, 0.1, 200).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();
  return true;
}

/**
 * Centres the shadow camera a little ahead of the view, snapped to whole shadow
 * texels so shadow edges don't shimmer as the camera moves.
 */
function followCamera(sun: DirectionalLight, camera: PerspectiveCamera, focus: Vector3, forward: Vector3): void {
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  focus.copy(camera.position).addScaledVector(forward, SHADOW_LEAD);
  focus.y = 0;
  snapToShadowTexels(sun, focus);
  setPosition(sun.target, focus);
  sun.position.copy(focus).addScaledVector(SUN_DIRECTION, SUN_DISTANCE);
}

/** Rounds `p` to the shadow map grid in light space. */
function snapToShadowTexels(sun: DirectionalLight, p: Vector3): void {
  const cam = sun.shadow.camera;
  const texel = (cam.right - cam.left) / sun.shadow.mapSize.x;
  p.applyMatrix4(LIGHT_INVERSE);
  p.x = Math.round(p.x / texel) * texel;
  p.y = Math.round(p.y / texel) * texel;
  p.applyMatrix4(LIGHT_BASIS);
}

function setPosition(object: Object3D, p: Vector3): void {
  object.position.copy(p);
  object.updateMatrixWorld();
}
