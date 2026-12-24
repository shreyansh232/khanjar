// Draws a frame: the world in linear light into a floating-point picture, then contact shading and light shafts,
// glow, and development to the screen. Also bakes, once, the light that never changes.
import {
  DepthFormat, DepthTexture, HalfFloatType, LinearFilter, NoToneMapping, PCFShadowMap, PMREMGenerator, SRGBColorSpace, Scene, UnsignedIntType,
  WebGLRenderer, WebGLRenderTarget, type Object3D, type PerspectiveCamera,
} from 'three';
import { attend, rests } from '../characters/onStage';
import { events } from '../core/events';
import { frameTime } from '../core/frameTime';
import { settings } from '../core/settings';
import type { Renderer } from '../core/types';
import { wait } from '../loading/frames';
import { cardIdle, Compiling, drawAll } from '../loading/rehearsal';
import { atmosphereOf, type Atmosphere } from './atmosphere';
import { wholeFirst } from './drawOrder';
import { BloomPass } from './passes/bloom';
import { DevelopPass } from './passes/develop';
import { SurroundPass } from './passes/surround';
import { ResolutionGovernor } from './governor';
import { QUALITY, type QualityLevel } from './quality';
import { installShaderGlobals, sharedUniforms } from './shaderGlobals';
import { bakeSkyVolume } from './skyVolume';

/** Brightness of the photographed sky as a light, against the sun's: by this hour open shade gets about a tenth of what sunlit ground does. */
const SKY_LIGHT = 1.7;
/** Longest wait (ms) for the bounced light: without it the world is flatter, but complete. */
const LIGHT_PATIENCE = 4000;
/** Frames until everything that is drawn once and kept has been: the sharp still shadows in the first, the wide ones in the second. */
const FIRST_FRAMES = 2;
/** How long (ms) a chosen quality has to stand before it is taken: he may be pressing on to the next one. */
const CHOOSING = 500;

/** What is drawn once before anybody sees it, from its beginning with the first of the world to its end with all of it. */
interface Rehearsal {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly atmosphere: Atmosphere;
  /** Where it is drawn: of the picture's kind, so that the shaders are the picture's, but tiny. */
  readonly nowhere: WebGLRenderTarget;
  readonly compiling: Compiling;
  readonly begun: readonly Promise<unknown>[];
  progress(more: { drawn?: number; shown?: number }): void;
}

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
  private rehearsal: Promise<Rehearsal | null> | null = null;
  private changing = false;
  /** The next picture is drawn already and only has to be shown. */
  private ahead = false;
  /** Qualities everything has been drawn at: the graphics card is prepared for them. */
  private readonly known = new Set<QualityLevel>();

  constructor(canvas: HTMLCanvasElement) {
    installShaderGlobals();
    this.renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setOpaqueSort(wholeFirst);
    // To ask whether a shader compiled is to wait for it, and players cannot do anything about the answer.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.info.autoReset = false; // one frame is several draws; the counters should show their sum
    settings.onChange(() => void this.takeQuality());
    events.on('combatStart', () => { if (this.governor.fight(true)) this.applySize(); });
    events.on('combatEnd', () => this.governor.fight(false));
  }

  get changingQuality(): boolean {
    return this.changing;
  }

  prepare(scene: Scene, camera: PerspectiveCamera, progress: (share: number) => void): void {
    this.rehearsal = this.beginRehearsal(scene, camera, progress);
    this.rehearsal.catch(() => undefined); // `rehearse` tells of it
  }

  async rehearse(): Promise<void> {
    const rehearsal = await this.rehearsal;
    if (!rehearsal) return;
    const { scene, camera, atmosphere, progress } = rehearsal;
    await this.drawBeforehand(rehearsal);
    for (let frame = 0; frame < FIRST_FRAMES; frame++) await this.inSteps(this.draw(scene, camera, atmosphere));
    progress({ shown: 1 });
  }

  private async drawBeforehand({ scene, camera, nowhere, compiling, begun, progress }: Rehearsal): Promise<void> {
    await compiling.addAll();
    await Promise.all(begun);
    await drawAll(this.renderer, scene, camera, nowhere, compiling, (share) => progress({ drawn: share }));
    compiling.dispose();
    nowhere.dispose();
    this.known.add(this.level);
  }

  private async beginRehearsal(scene: Scene, camera: PerspectiveCamera, tell: (share: number) => void): Promise<Rehearsal | null> {
    const atmosphere = atmosphereOf(scene);
    if (!atmosphere) return null;
    const done = { compiled: 0, drawn: 0, shown: 0 };
    const progress = (more: Partial<typeof done>): void => {
      Object.assign(done, more);
      tell(0.35 * done.compiled + 0.6 * done.drawn + 0.05 * done.shown);
    };
    if (!scene.environment) this.reflectSky(scene, atmosphere);
    const nowhere = pictureTarget(this.level.samples);
    const compiling = new Compiling(this.renderer, scene, camera, nowhere, (share) => progress({ compiled: share }));
    const passes = [this.surround, this.bloom, this.develop].flatMap((pass) => pass.compile(this.renderer));
    const light = compiling.addAll().then(() => this.settleLight(atmosphere));
    const begun = [light, ...passes];
    void Promise.allSettled(begun); // whoever waits for them hears of it
    return { scene, camera, atmosphere, nowhere, compiling, begun, progress };
  }

  /** The light that never changes, worked out while the first shaders compile: the graphics card has little else to do then. */
  private async settleLight(atmosphere: Atmosphere): Promise<void> {
    await Promise.race([atmosphere.still?.answered, wait(LIGHT_PATIENCE)]);
    await this.inSteps(this.bakeVolume(atmosphere));
  }

  /** Runs `drawing` with a pause at every yield, until the graphics card has caught up. */
  private async inSteps(drawing: Generator<unknown>): Promise<void> {
    for (const step of drawing) {
      await step;
      await cardIdle(this.renderer);
    }
  }

  render(scene: Scene, camera: PerspectiveCamera): void {
    if (!this.ahead) this.drawAhead(scene, camera);
    this.ahead = false;
    this.show(camera);
  }

  drawAhead(scene: Scene, camera: PerspectiveCamera): void {
    const atmosphere = atmosphereOf(scene);
    if (!atmosphere) return;
    const gl = this.renderer.getContext();
    for (const _ of this.drawUnseen(scene, camera, atmosphere)) gl.flush(); // the graphics card begins with each part at once
    this.ahead = true;
  }

  /** One frame. It may pause at every yield, if nothing changes meanwhile, and wait for what is yielded: the first one takes too long to do at a stretch. */
  private* draw(scene: Scene, camera: PerspectiveCamera, atmosphere: Atmosphere): Generator<unknown> {
    yield* this.drawUnseen(scene, camera, atmosphere);
    this.show(camera);
  }

  /** All of a frame but its last step, the one that puts it on the screen. */
  private* drawUnseen(scene: Scene, camera: PerspectiveCamera, atmosphere: Atmosphere): Generator<unknown> {
    this.renderer.info.reset();
    this.governResolution();
    sharedUniforms.uTime.value = frameTime() / 1000;
    yield* this.bakeVolume(atmosphere);
    atmosphere.dome.position.copy(camera.position);
    atmosphere.sun.setQuality(this.level.shadowMap);
    // Cloth swings from where the bodies have got to, so everything is placed first and once.
    placeMoving(scene, atmosphere.still?.world);
    camera.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false; // or every drawing below would place everything again
    attend(camera, this.governor.reach);
    atmosphere.sun.follow(this.renderer, scene, camera, atmosphere.still?.world);
    yield;
    this.renderer.setRenderTarget(this.picture);
    this.renderer.render(scene, camera);
    scene.matrixWorldAutoUpdate = true;
    yield;
    const depth = this.picture.depthTexture as DepthTexture;
    if (this.level.occlusion) this.surround.render(this.renderer, depth, camera, atmosphere.sun);
    yield;
    this.bloom.render(this.renderer, this.picture);
    yield;
  }

  /** Develops the picture drawn last to the screen. */
  private show(camera: PerspectiveCamera): void {
    this.develop.render(this.renderer, {
      scene: this.picture.texture, depth: this.picture.depthTexture as DepthTexture, surround: this.level.occlusion ? this.surround.texture : null,
      bloom: this.bloom.texture, near: camera.near, far: camera.far,
    });
  }

  get strained(): boolean {
    return this.governor.reach < 1;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.applySize();
  }

  /** Sky reflections. Every shader is compiled for a world that has them, so nothing may be drawn before. */
  private reflectSky(scene: Scene, atmosphere: Atmosphere): void {
    const pmrem = new PMREMGenerator(this.renderer);
    const sky = new Scene();
    sky.add(atmosphere.domeForLight);
    scene.environment = pmrem.fromScene(sky, 0, 1, 1000).texture;
    scene.environmentIntensity = SKY_LIGHT;
    pmrem.dispose();
  }

  /** How much sky and bounced light reaches every corner, as soon as it is worked out. */
  private* bakeVolume(atmosphere: Atmosphere): Generator<unknown> {
    const still = atmosphere.still;
    if (!still?.bounce) return;
    yield* bakeSkyVolume(this.renderer, still.world, still.bounce);
    still.bounce = null; // it lives on the graphics card now
  }

  private governResolution(): void {
    const now = frameTime();
    if (this.lastFrame && this.governor.frame(now - this.lastFrame)) this.applySize();
    this.lastFrame = now;
  }

  /** Goes over to the quality he has chosen. Its picture is of another kind, for which the graphics card has to prepare everything anew. */
  private async takeQuality(): Promise<void> {
    if (this.changing || this.level === QUALITY[settings.values.quality]) return; // the loop below sees to a change of mind
    this.changing = true;
    const stage = await this.rehearsal?.catch(() => null);
    for (await wait(CHOOSING); this.level !== QUALITY[settings.values.quality]; await wait(CHOOSING)) {
      this.level = QUALITY[settings.values.quality];
      this.surround.dispose();
      this.surround = new SurroundPass(this.level);
      if (stage && !this.known.has(this.level)) await this.rehearseAgain(stage);
      this.picture.dispose();
      this.picture = pictureTarget(this.level.samples);
      this.applySize();
      if (stage) this.render(stage.scene, stage.camera); // at once: the new size has wiped the screen
    }
    this.changing = false;
  }

  private async rehearseAgain({ scene, camera }: Rehearsal): Promise<void> {
    this.prepare(scene, camera, () => undefined);
    try {
      const rehearsal = await this.rehearsal;
      if (rehearsal) await this.drawBeforehand(rehearsal);
    } catch (err) {
      console.warn('the new picture quality was not drawn beforehand, so play may stutter at first:', err);
    }
  }

  private applySize(): void {
    this.ahead = false; // what was drawn was of the old size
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
