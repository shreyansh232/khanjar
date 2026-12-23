// The sun as two directional lights that the shaders treat as one: `near` casts sharp shadows round the camera every
// frame, `far` holds a shadow map of the whole still world, drawn afresh only now and then. See shaders/sunShadow.ts.
import {
  DirectionalLight, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget, type Object3D, type Scene, type WebGLRenderer,
} from 'three';
import { sharedUniforms } from './shaderGlobals';
import { SUN_DIRECTION } from './sun';

const SUN_COLOR = 0xffd3a1;
const SUN_INTENSITY = 5.0;
/** Half-width (m) of the sharp shadow map, and how far ahead of the camera it is centred. */
const NEAR = { half: 27, lead: 17, distance: 90, depth: 180 };
/** The still map: a wide view of the unmoving world, drawn again only when the camera has gone `renew` metres. */
const FAR = { half: 125, distance: 190, depth: 380, size: 4096, renew: 24 };
/** Rotation into the sun's view space (and back), for texel snapping. */
const LIGHT_BASIS = new Matrix4().lookAt(SUN_DIRECTION, new Vector3(), new Vector3(0, 1, 0));
const LIGHT_INVERSE = LIGHT_BASIS.clone().invert();

export class SunRig {
  readonly near = sunLight(NEAR.half, NEAR.depth, -0.02 / NEAR.depth, 0.015);
  readonly far = sunLight(FAR.half, FAR.depth, -0.09 / FAR.depth, 0.05);
  private readonly focus = new Vector3();
  private readonly forward = new Vector3();
  private readonly farCentre = new Vector3(Infinity, 0, 0);
  private readonly nothing = new WebGLRenderTarget(1, 1);
  /** Sees nothing, so drawing with it fills shadow maps and no picture. */
  private readonly blind = new PerspectiveCamera(1, 1, 0.01, 0.02);

  constructor(scene: Scene) {
    this.near.shadow.mapSize.setScalar(4096);
    this.far.shadow.mapSize.setScalar(FAR.size);
    this.far.shadow.autoUpdate = false;
    sharedUniforms.uSunRange.value.set(NEAR.depth, NEAR.half * 2, FAR.depth, FAR.half * 2);
    scene.add(this.near, this.near.target, this.far, this.far.target);
  }

  setNearMapSize(size: number): void {
    if (this.near.shadow.mapSize.x === size) return;
    this.near.shadow.mapSize.setScalar(size);
    this.near.shadow.map?.dispose();
    this.near.shadow.map = null;
  }

  /** Aims the sharp map at what the camera looks at, moving in whole texels so edges do not crawl. */
  follow(camera: PerspectiveCamera): void {
    camera.getWorldDirection(this.forward);
    this.forward.y *= 0.35;
    this.forward.normalize();
    this.focus.copy(camera.position).addScaledVector(this.forward, NEAR.lead);
    const texel = (NEAR.half * 2) / this.near.shadow.mapSize.x;
    this.focus.applyMatrix4(LIGHT_INVERSE);
    this.focus.x = Math.round(this.focus.x / texel) * texel;
    this.focus.y = Math.round(this.focus.y / texel) * texel;
    this.focus.applyMatrix4(LIGHT_BASIS);
    place(this.near, this.focus, NEAR.distance);
  }

  /** Keeps the still map round the camera, drawing it with everything that moves (all but `still`) hidden. */
  renewFar(renderer: WebGLRenderer, scene: Scene, still: Object3D, camera: PerspectiveCamera): void {
    if (camera.position.distanceTo(this.farCentre) < FAR.renew) return;
    this.farCentre.copy(camera.position);
    place(this.far, this.farCentre, FAR.distance);
    const hidden = scene.children.filter((c) => c !== still && c.visible && !(c as DirectionalLight).isLight);
    for (const child of hidden) child.visible = false;
    this.blind.position.copy(camera.position);
    this.near.shadow.autoUpdate = false;
    this.far.shadow.needsUpdate = true;
    renderer.setRenderTarget(this.nothing);
    renderer.render(scene, this.blind);
    this.near.shadow.autoUpdate = true;
    for (const child of hidden) child.visible = true;
  }
}

function sunLight(half: number, depth: number, bias: number, normalBias: number): DirectionalLight {
  const light = new DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  light.castShadow = true;
  light.shadow.bias = bias;
  light.shadow.normalBias = normalBias;
  const cam = light.shadow.camera;
  cam.left = cam.bottom = -half;
  cam.right = cam.top = half;
  cam.near = 1;
  cam.far = depth + 1;
  return light;
}

function place(light: DirectionalLight, focus: Vector3, distance: number): void {
  light.target.position.copy(focus);
  light.target.updateMatrixWorld();
  light.position.copy(focus).addScaledVector(SUN_DIRECTION, distance);
  light.updateMatrixWorld();
}
