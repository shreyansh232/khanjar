// Plays one scene at a time: walks the playhead through its shots, moves the camera, cues the staged
// cast, shows subtitles and cards, fades, and lets the player skip. Announces start and end on the bus.
import type { Vector3 } from 'three';
import { events, type CutsceneId } from '../core/events';
import type { GameContext } from '../core/types';
import { ClearSet } from './clearSet';
import type { FillLight } from './fillLight';
import { placeCamera } from './framing';
import { followAngle, lerp3, sampleCamera, sway, turnBy, type CameraKey, type Vec3 } from './keyframes';
import { Night } from './night';
import { Operator, type FramedFace } from './operator';
import type { CutsceneOverlay } from './overlay';
import type { Space } from './space';
import type { Performer } from './performer';
import type { Stage } from './stage';
import { advance, blackness, lineAt, SkipHold, type Playhead } from './timeline';
import type { Scene, Shot } from './types';

/** How quickly a riding camera swings round after the man it follows turns, 1/s. */
const YAW_FOLLOW_RATE = 1.6;
const NO_OFFSET: Vec3 = [0, 0, 0];
/** How much of a followed face's movement the camera turns with when someone else shares the picture. */
const SHARED_FOLLOW = 0.5;

/** Held to skip (Menu and A on a controller arrive as Enter and Space); Esc skips at once. */
const HOLD_TO_SKIP = ['Enter', 'Space', 'NumpadEnter'] as const;

/** Where a shot that has to wait stands still, before its end; and how long it waits at the most, s. */
const LAST_MOMENT = 0.02;
const PATIENCE = 12;

export class Director {
  private scene: Scene | null = null;
  private shots: (Shot | undefined)[] = [];
  private head: Playhead = { shot: 0, local: 0 };
  private entered = -1;
  /** How long the shot has been waiting for something, s. */
  private waited = 0;
  private gameplayFov = 60;
  private readonly skip = new SkipHold();
  private readonly set = new ClearSet();
  /** The smoothed facing a riding camera follows. */
  private yaw = 0;
  /** A hold only counts once the buttons have been let go since the scene began (Begin, a free-run). */
  private armed = false;
  private readonly operator: Operator;
  /** The current shot's camera move, once the operator has seen the actors in place. */
  private keys: readonly CameraKey[] = [];
  /** How many of the current shot's sounds have been asked for. */
  private sounded = 0;
  /** Where the followed face was on the shot's first frame. */
  private followedFrom: Vec3 | null = null;
  private readonly night: Night;

  constructor(private readonly ctx: GameContext, private readonly stage: Stage, private readonly overlay: CutsceneOverlay, private readonly fill: FillLight) {
    this.operator = new Operator(ctx.scene, ctx.collision, ctx.camera, stage.cast);
    this.night = new Night(ctx.scene);
  }

  /** What is drawn around a point, for scripts that block actors where a scene happens to play. */
  readonly spaceAt = (at: Vector3): Space => this.operator.spaceAt(at);

  /** Everybody in the scene now, by cue id. */
  get cast(): ReadonlyMap<string, Performer> {
    return this.stage.cast();
  }

  /** The faces the shot on screen is about and how they sit in the frame (empty for wides and during play). */
  get framing(): FramedFace[] {
    return this.scene ? this.operator.framing() : [];
  }

  get playing(): CutsceneId | null {
    return this.scene?.id ?? null;
  }

  /** Index of the shot on screen, -1 when nothing plays. */
  get shot(): number {
    return this.scene ? this.head.shot : -1;
  }

  /** How fast the world runs under the current shot (1 when nothing plays). */
  get worldSpeed(): number {
    return this.scene ? this.build(this.head.shot).worldSpeed ?? 1 : 1;
  }

  play(scene: Scene): void {
    if (this.scene) this.end(true);
    this.scene = scene;
    this.shots = [];
    this.head = { shot: 0, local: 0 };
    this.entered = -1;
    this.gameplayFov = this.ctx.camera.fov;
    this.skip.reset();
    this.armed = false;
    this.operator.reset();
    this.overlay.open();
    if (scene.clearSet) this.set.open(this.ctx.scene, (person) => this.stage.has(person) || !!scene.clearSet?.keep.includes(person));
    events.emit('cutsceneStart', { scene: scene.id });
    this.show(0);
  }

  update(dt: number): void {
    const scene = this.scene;
    if (!scene) return;
    const { input } = this.ctx;
    const holding = HOLD_TO_SKIP.some((code) => input.isDown(code));
    if (!holding) this.armed = true;
    if (input.wasPressed('Mouse0')) this.skip.remind();
    if (input.wasPressed('Escape') || this.skip.update(dt, holding && this.armed)) {
      this.end(true);
      return;
    }
    const next = advance(this.head, this.within(dt), scene.shots.length, (i) => this.build(i).duration);
    if (!next) {
      this.end(false);
      return;
    }
    this.head = next;
    this.show(dt);
  }

  /** `dt`, or no more than what is left of a shot that has to wait. */
  private within(dt: number): number {
    const { duration, waitFor } = this.build(this.head.shot);
    const left = duration - this.head.local - LAST_MOMENT;
    if (dt < left || !waitFor || this.waited > PATIENCE || waitFor()) {
      this.waited = 0;
      return dt;
    }
    this.waited += dt;
    return Math.max(0, left);
  }

  /** Ends the scene now (played out or skipped) and hands the world back. */
  end(skipped: boolean): void {
    const scene = this.scene;
    if (!scene) return;
    this.scene = null;
    this.stage.clear();
    events.emit('sceneCue', { sound: 'music:' });
    this.set.close();
    this.fill.light(this.ctx.camera, null);
    this.night.set(false);
    this.overlay.close();
    this.ctx.camera.fov = this.gameplayFov;
    this.ctx.camera.updateProjectionMatrix();
    scene.finish?.();
    events.emit('cutsceneEnd', { scene: scene.id, skipped });
  }

  private build(index: number): Shot {
    const built = this.shots[index];
    if (built) return built;
    const source = this.scene!.shots[index];
    const shot = typeof source === 'function' ? source() : source;
    this.shots[index] = shot;
    return shot;
  }

  /** Renders the playhead: enters a new shot when it changed, then camera, cast and overlay. */
  private show(dt: number): void {
    const { shot: index, local } = this.head;
    const shot = this.build(index);
    if (index !== this.entered) {
      this.entered = index;
      this.stage.enter(shot.cast ?? [], shot.clearCast ?? false);
      this.overlay.setGrade(shot.grade);
      this.night.set(shot.grade === 'night');
      this.overlay.showCard(shot.card ?? null);
      this.yaw = shot.anchorYaw?.() ?? 0;
      this.operator.release();
      this.keys = typeof shot.camera === 'function' ? shot.camera(this.operator) : shot.camera;
      this.followedFrom = null;
      this.sounded = 0;
    }
    this.overlay.showSheets(shot.sheets ?? [], local);
    this.sound(shot, local);
    shot.each?.(local);
    const clearing = this.scene?.clearSet;
    if (clearing) this.set.update(clearing.around(), shot.emptyStreets ? Infinity : clearing.radius);
    this.stage.update(dt * (shot.worldSpeed ?? 1), local);
    this.fill.night = shot.grade === 'night';
    this.frame(shot, local, dt);
    this.overlay.pins.show(shot.pins ?? [], local, this.ctx.camera);
    this.overlay.showLine(lineAt(shot.lines ?? [], local));
    this.overlay.setBlack(shot.black ? 1 : blackness(local, shot.duration, shot.fadeIn, shot.fadeOut), shot.black);
    if (shot.release && local >= shot.duration - shot.release) this.overlay.releaseBars();
    this.overlay.showSkip(this.skip.hintVisible, this.skip.progress);
    this.overlay.setFocus(shot.focus ? this.operator.locate(shot.focus) : null);
  }

  private sound({ sounds = [] }: Shot, local: number): void {
    while (this.sounded < sounds.length && sounds[this.sounded].t <= local) {
      const { sound, at, gain, rate } = sounds[this.sounded++];
      events.emit('sceneCue', { sound, gain, rate, at: at && { x: at[0], y: at[1], z: at[2] } });
    }
  }

  private frame(shot: Shot, local: number, dt: number): void {
    const pose = sampleCamera(this.keys, local, shot.ease);
    const anchor = shot.anchor?.() ?? NO_OFFSET;
    if (shot.anchorYaw) this.yaw = followAngle(this.yaw, shot.anchorYaw(), YAW_FOLLOW_RATE, dt);
    const turn = shot.anchorYaw ? this.yaw : 0;
    const drift = sway(local, this.entered, shot.handheld ?? (typeof shot.camera === 'function' ? 1 : 0));
    const pos = add(add(turnBy(pose.pos, turn), anchor), drift);
    const look = shot.follow ? this.following(shot.follow, pose.look) : add(turnBy(pose.look, turn), anchor);
    placeCamera(this.ctx.camera, this.ctx.collision.colliders, pos, look, pose.fov, shot.keepClear);
    const lit = shot.focus ?? shot.lit;
    this.fill.light(this.ctx.camera, lit ? this.operator.faceOf(lit) : null, this.operator.shade);
  }

  /** The look point carried along with the followed face: all the way when he is alone in the picture. */
  private following(id: string, look: Vec3): Vec3 {
    const at = this.operator.faceOf(id).toArray();
    this.followedFrom ??= at;
    const moved: Vec3 = [at[0] - this.followedFrom[0], at[1] - this.followedFrom[1], at[2] - this.followedFrom[2]];
    return add(look, lerp3(NO_OFFSET, moved, this.operator.alone ? 1 : SHARED_FOLLOW));
  }
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
