// Draws a frame: the world in linear light into a floating-point picture, then contact shading and light shafts,
// glow, and development to the screen. Also bakes, once, the light that never changes.
import {
  DepthFormat, DepthTexture, HalfFloatType, LinearFilter, NoToneMapping, PCFShadowMap, PMREMGenerator, SRGBColorSpace, Scene, UnsignedIntType,
  WebGLRenderer, WebGLRenderTarget, type Object3D, type PerspectiveCamera,
} from 'three';
import { attend, rests } from '../characters/onStage';
import { settings } from '../core/settings';
import type { Renderer } from '../core/types';
import { atmosphereOf, type Atmosphere } from './atmosphere';
import { wholeFirst } from './drawOrder';
import { BloomPass } from './passes/bloom';
import { DevelopPass } from './passes/develop';
import { SurroundPass } from './passes/surround';
import { QUALITY, ResolutionGovernor, type QualityLevel } from './quality';
import { installShaderGlobals, sharedUniforms } from './shaderGlobals';
import { bakeSkyVolume } from './skyVolume';

/** Brightness of the photographed sky as a light, against the sun's: by this hour open shade gets about a tenth of what sunlit ground does. */
const SKY_LIGHT = 1.7;

class FrameRenderer implements Renderer {
  readonly renderer: WebGLRenderer;
  private level: QualityLevel = QUALITY[settings.values.quality];
  private readonly governor = new ResolutionGovernor();
  private picture = pictureTarget(this.level.samples);
  private surround = new SurroundPass(this.level);
  private readonly bloom = new BloomPass();
  private readonly develop = new DevelopPass();
  private size = { w: 1, h: 1 };
  private lastFrame = 0;

  constructor(canvas: HTMLCanvasElement) {
    installShaderGlobals();
    this.renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setOpaqueSort(wholeFirst);
    this.renderer.info.autoReset = false; // one frame is several draws; the counters should show their sum
    settings.onChange(({ quality }) => this.setLevel(QUALITY[quality]));
  }

  render(scene: Scene, camera: PerspectiveCamera): void {
    const atmosphere = atmosphereOf(scene);
    if (!atmosphere) return;
    this.renderer.info.reset();
    this.governResolution();
    sharedUniforms.uTime.value = performance.now() / 1000;
    this.bakeStillLight(scene, atmosphere);
    atmosphere.dome.position.copy(camera.position);
    atmosphere.sun.setQuality(this.level.shadowMap);
    // Cloth swings from where the bodies have got to, so everything is placed first and once.
    placeMoving(scene, atmosphere.still?.world);
    camera.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false; // or every drawing below would place everything again
    attend(camera, this.governor.reach);
    atmosphere.sun.follow(this.renderer, scene, camera, atmosphere.still?.world);
    this.renderer.setRenderTarget(this.picture);
    this.renderer.render(scene, camera);
    scene.matrixWorldAutoUpdate = true;
    const depth = this.picture.depthTexture as DepthTexture;
    if (this.level.occlusion) this.surround.render(this.renderer, depth, camera, atmosphere.sun);
    this.bloom.render(this.renderer, this.picture);
    this.develop.render(this.renderer, {
      scene: this.picture.texture, depth, surround: this.level.occlusion ? this.surround.texture : null, bloom: this.bloom.texture,
      near: camera.near, far: camera.far,
    });
  }

  get strained(): boolean {
    return this.governor.reach < 1;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.applySize();
  }

  /** Sky reflections at once; how much sky and bounced light reaches every corner as soon as it is worked out. */
  private bakeStillLight(scene: Scene, atmosphere: Atmosphere): void {
    if (!scene.environment) {
      const pmrem = new PMREMGenerator(this.renderer);
      const sky = new Scene();
      sky.add(atmosphere.domeForLight);
      scene.environment = pmrem.fromScene(sky, 0, 1, 1000).texture;
      scene.environmentIntensity = SKY_LIGHT;
      pmrem.dispose();
    }
    const still = atmosphere.still;
    if (!still?.bounce) return;
    bakeSkyVolume(this.renderer, still.world, still.bounce);
    still.bounce = null; // it lives on the graphics card now
  }

  private governResolution(): void {
    const now = performance.now();
    if (this.lastFrame && this.governor.frame(now - this.lastFrame)) this.applySize();
    this.lastFrame = now;
  }

  private setLevel(level: QualityLevel): void {
    if (level === this.level) return;
    this.level = level;
    this.picture.dispose();
    this.picture = pictureTarget(level.samples);
    this.surround.dispose();
    this.surround = new SurroundPass(level);
    this.applySize();
  }

  private applySize(): void {
    const ratio = Math.min(window.devicePixelRatio, this.level.maxPixelRatio) * this.governor.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.size.w, this.size.h, false);
    const w = this.renderer.domElement.width;
    const h = this.renderer.domElement.height;
    for (const part of [this.picture, this.surround, this.bloom, this.develop] as const) {
      if (part instanceof WebGLRenderTarget) part.setSize(w, h);
      else part.resize(w, h);
    }
  }
}

/** Places all that may have moved since the last frame. The still world never does, people far off wait for their next pose, and what is hidden until it is shown. */
function placeMoving(scene: Scene, still: Object3D | undefined): void {
  for (const o of scene.children) if (o !== still && o.visible && !rests(o)) o.updateMatrixWorld();
}

function pictureTarget(samples: number): WebGLRenderTarget {
  const depthTexture = new DepthTexture(1, 1, UnsignedIntType);
  depthTexture.format = DepthFormat;
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType, samples, minFilter: LinearFilter, magFilter: LinearFilter, depthTexture, stencilBuffer: false,
  });
}

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  return new FrameRenderer(canvas);
}
