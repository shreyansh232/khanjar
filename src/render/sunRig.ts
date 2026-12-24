// The sun as three directional lights that the shaders treat as one, each with a shadow map of its own: `near` holds the
// unmoving world sharply round the camera, `far` the same world to the haze, and `moving` everything that moves. Only
// the last is drawn every frame. See shaders/sunShadow.ts.
import {
  DepthTexture, DirectionalLight, Matrix4, NearestFilter, OrthographicCamera, UnsignedShortType, Vector3, WebGLRenderTarget, type Object3D,
  type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three';
import { sharedUniforms } from './shaderGlobals';
import { SUN_DIRECTION } from './sun';

const SUN_COLOR = 0xffd3a1;
const SUN_INTENSITY = 6.8;
/** Half-width (m) of each map, how far ahead of the camera it is centred, and how far that point may stray before the map is drawn again. */
const NEAR = { half: 33, lead: 17, stray: 6, distance: 95, depth: 190 };
const FAR = { half: 125, lead: 0, stray: 24, distance: 190, depth: 380, size: 2048 };
const MOVING = { half: 20, lead: 13, distance: 60, depth: 120 };
/** So far (m) to the side there is no world. */
const NOWHERE = 1e6;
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
  /**
   * Depth buffers by size. A map needs one only while it is drawn, so maps of one size share it: at 4096 that saves 96 MB.
   * It only sorts; what the shaders read is the finer depth kept in the map's colours, so 16 bits do.
   */
  private readonly depths = new Map<number, DepthTexture>();
  private readonly nothing = new WebGLRenderTarget(1, 1);
  /**
   * Sees nothing, so drawing with it fills shadow maps and no picture. It stands where the player's camera does, because
   * the world picks its detail by that, but looks at a spot far outside the world: whatever it stood in would be drawn,
   * and as this target is of another kind than the picture, the card would build every shader once more for it.
   */
  private readonly blind = new OrthographicCamera(NOWHERE, NOWHERE + 1, 1, 0, 0, 1);
  /** Meshes of the still world that cast. They are marked as casting only while a still map is drawn. */
  private readonly stillCasters = new Set<Object3D>();

  constructor(scene: Scene) {
    this.resize(this.far, FAR.size);
    this.setQuality(4096);
    this.near.shadow.autoUpdate = this.far.shadow.autoUpdate = false;
    sharedUniforms.uSunRange.value.set(NEAR.depth, NEAR.half * 2, FAR.depth, FAR.half * 2);
    sharedUniforms.uMovingRange.value.set(MOVING.depth, MOVING.half * 2);
    for (const light of [this.near, this.far, this.moving]) scene.add(light, light.target);
  }

  /** Texels along a side of the sharp map; the one for what moves has half as many over a smaller ground. */
  setQuality(size: number): void {
    if (this.near.shadow.mapSize.x === size) return;
    this.resize(this.near, size);
    this.resize(this.moving, size / 2);
    this.nearCentre.x = Infinity;
  }

  private resize({ shadow }: DirectionalLight, size: number): void {
    if (shadow.map) {
      shadow.map.depthTexture = null; // others may be drawn with it
      shadow.map.dispose();
    }
    let depthTexture = this.depths.get(size);
    if (!depthTexture) this.depths.set(size, (depthTexture = new DepthTexture(size, size, UnsignedShortType)));
    shadow.mapSize.setScalar(size);
    shadow.map = new WebGLRenderTarget(size, size, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture });
  }

  /** Aims the moving map, and draws a still map again if the camera has left the middle of it. Call when everything is in place. */
  follow(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, still: Object3D | undefined): void {
    place(this.moving, this.snapped(aim(this.focus, camera, MOVING.lead), this.moving, MOVING.half), MOVING.distance);
    if (!still) return;
    if (this.stillCasters.size === 0) {
      this.sweep(still);
      this.passBy(renderer, still);
    }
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

  /** What casts in the still world, for whoever warms it up piece by piece. */
  casters(still: Object3D): readonly Object3D[] {
    this.sweep(still);
    return [...this.stillCasters];
  }

  /**
   * Draws some of the still casters round the camera for the sake of their first use only: their shapes are uploaded and
   * their programs built. The map holds nothing useful afterwards; `follow` draws it whole as it would have anyway.
   */
  warm(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, still: Object3D, casters: readonly Object3D[]): void {
    place(this.far, aim(this.focus, camera, FAR.lead), FAR.distance);
    this.farCentre.x = Infinity;
    this.drawStill(this.far, renderer, scene, still, camera, casters);
  }

  /** Moves `focus` by whole texels only, so edges do not crawl. */
  private snapped(focus: Vector3, light: DirectionalLight, half: number): Vector3 {
    const texel = (half * 2) / light.shadow.mapSize.x;
    focus.applyMatrix4(LIGHT_INVERSE);
    focus.x = Math.round(focus.x / texel) * texel;
    focus.y = Math.round(focus.y / texel) * texel;
    return focus.applyMatrix4(LIGHT_BASIS);
  }

  /**
   * Keeps the still world out of the map for what moves: nothing in it casts there, and three would visit every object of
   * it each frame to find that out. By the time three draws shadow maps it has already chosen what the picture shows.
   */
  private passBy({ shadowMap }: WebGLRenderer, still: Object3D): void {
    const draw = shadowMap.render;
    shadowMap.render = (lights, scene, camera) => {
      still.visible = this.near.shadow.needsUpdate || this.far.shadow.needsUpdate;
      draw.call(shadowMap, lights, scene, camera);
      still.visible = true;
    };
  }

  /** Takes over the casters of the still world, including any added since. */
  private sweep(still: Object3D): void {
    still.traverse((o) => { if (o.castShadow) this.stillCasters.add(o); });
    for (const o of this.stillCasters) o.castShadow = false;
  }

  private drawStill(
    light: DirectionalLight, renderer: WebGLRenderer, scene: Scene, still: Object3D, camera: PerspectiveCamera, casters?: readonly Object3D[],
  ): void {
    this.sweep(still);
    const hidden = scene.children.filter((c) => c !== still && c.visible && !(c as DirectionalLight).isLight);
    for (const child of hidden) child.visible = false;
    for (const o of casters ?? this.stillCasters) o.castShadow = true;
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
  cam.updateProjectionMatrix(); // three would do it only for maps it makes itself
  return light;
}

function place(light: DirectionalLight, focus: Vector3, distance: number): void {
  light.target.position.copy(focus);
  light.target.updateMatrixWorld();
  light.position.copy(focus).addScaledVector(SUN_DIRECTION, distance);
  light.updateMatrixWorld();
}
