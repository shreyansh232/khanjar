// The sun as three directional lights that the shaders treat as one, each with a shadow map of its own: `near` holds the
// unmoving world sharply round the camera, `far` the same world to the haze, and `moving` everything that moves. Only
// the last is drawn every frame. See shaders/sunShadow.ts.
import {
  DirectionalLight, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget, type Object3D, type Scene, type WebGLRenderer,
} from 'three';
import { sharedUniforms } from './shaderGlobals';
import { SUN_DIRECTION } from './sun';

const SUN_COLOR = 0xffd3a1;
const SUN_INTENSITY = 8.5;
/** Half-width (m) of each map, how far ahead of the camera it is centred, and how far that point may stray before the map is drawn again. */
const NEAR = { half: 33, lead: 17, stray: 6, distance: 95, depth: 190 };
const FAR = { half: 125, lead: 0, stray: 24, distance: 190, depth: 380, size: 4096 };
const MOVING = { half: 20, lead: 13, distance: 60, depth: 120 };
/** Rotation into the sun's view space (and back), for texel snapping. */
const LIGHT_BASIS = new Matrix4().lookAt(SUN_DIRECTION, new Vector3(), new Vector3(0, 1, 0));
const LIGHT_INVERSE = LIGHT_BASIS.clone().invert();

export class SunRig {
  readonly near = sunLight(NEAR.half, NEAR.depth, -0.02 / NEAR.depth, 0.015);
  readonly far = sunLight(FAR.half, FAR.depth, -0.09 / FAR.depth, 0.05);
  readonly moving = sunLight(MOVING.half, MOVING.depth, -0.02 / MOVING.depth, 0.015);
  private readonly nearCentre = new Vector3(Infinity, 0, 0);
  private readonly farCentre = new Vector3(Infinity, 0, 0);
  private readonly focus = new Vector3();
  private readonly nothing = new WebGLRenderTarget(1, 1);
  /** Sees nothing, so drawing with it fills shadow maps and no picture. */
  private readonly blind = new PerspectiveCamera(1, 1, 0.01, 0.02);
  /** Meshes of the still world that cast. They are marked as casting only while a still map is drawn. */
  private readonly stillCasters = new Set<Object3D>();

  constructor(scene: Scene) {
    this.far.shadow.mapSize.setScalar(FAR.size);
    this.setQuality(4096);
    this.near.shadow.autoUpdate = this.far.shadow.autoUpdate = false;
    sharedUniforms.uSunRange.value.set(NEAR.depth, NEAR.half * 2, FAR.depth, FAR.half * 2);
    sharedUniforms.uMovingRange.value.set(MOVING.depth, MOVING.half * 2);
    for (const light of [this.near, this.far, this.moving]) scene.add(light, light.target);
  }

  /** Texels along a side of the sharp map; the one for what moves has half as many over a smaller ground. */
  setQuality(size: number): void {
    if (this.near.shadow.mapSize.x === size) return;
    resizeMap(this.near, size);
    resizeMap(this.moving, size / 2);
    this.nearCentre.x = Infinity;
  }

  /** Aims the moving map, and draws a still map again if the camera has left the middle of it. Call when everything is in place. */
  follow(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, still: Object3D | undefined): void {
    place(this.moving, this.snapped(aim(this.focus, camera, MOVING.lead), this.moving, MOVING.half), MOVING.distance);
    if (!still) return;
    if (this.stillCasters.size === 0) this.sweep(still);
    // At most one still map a frame: together they would be felt.
    if (aim(this.focus, camera, NEAR.lead).distanceTo(this.nearCentre) > NEAR.stray) {
      this.nearCentre.copy(this.focus);
      place(this.near, this.snapped(this.focus, this.near, NEAR.half), NEAR.distance);
      this.drawStill(this.near, renderer, scene, still, camera);
    } else if (aim(this.focus, camera, FAR.lead).distanceTo(this.farCentre) > FAR.stray) {
      this.farCentre.copy(this.focus);
      place(this.far, this.focus, FAR.distance);
      this.drawStill(this.far, renderer, scene, still, camera);
    }
  }

  /** Moves `focus` by whole texels only, so edges do not crawl. */
  private snapped(focus: Vector3, light: DirectionalLight, half: number): Vector3 {
    const texel = (half * 2) / light.shadow.mapSize.x;
    focus.applyMatrix4(LIGHT_INVERSE);
    focus.x = Math.round(focus.x / texel) * texel;
    focus.y = Math.round(focus.y / texel) * texel;
    return focus.applyMatrix4(LIGHT_BASIS);
  }

  /** Takes over the casters of the still world, including any added since. */
  private sweep(still: Object3D): void {
    still.traverse((o) => { if (o.castShadow) this.stillCasters.add(o); });
    for (const o of this.stillCasters) o.castShadow = false;
  }

  private drawStill(light: DirectionalLight, renderer: WebGLRenderer, scene: Scene, still: Object3D, camera: PerspectiveCamera): void {
    this.sweep(still);
    const hidden = scene.children.filter((c) => c !== still && c.visible && !(c as DirectionalLight).isLight);
    for (const child of hidden) child.visible = false;
    for (const o of this.stillCasters) o.castShadow = true;
    this.blind.position.copy(camera.position);
    this.moving.shadow.autoUpdate = false;
    light.shadow.needsUpdate = true;
    renderer.setRenderTarget(this.nothing);
    renderer.render(scene, this.blind);
    this.moving.shadow.autoUpdate = true;
    for (const o of this.stillCasters) o.castShadow = false;
    for (const child of hidden) child.visible = true;
  }
}

/** The point `lead` metres ahead of the camera, barely affected by looking up or down. */
function aim(out: Vector3, camera: PerspectiveCamera, lead: number): Vector3 {
  camera.getWorldDirection(out);
  out.y *= 0.35;
  return out.normalize().multiplyScalar(lead).add(camera.position);
}

function resizeMap(light: DirectionalLight, size: number): void {
  light.shadow.mapSize.setScalar(size);
  light.shadow.map?.dispose();
  light.shadow.map = null;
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
