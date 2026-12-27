// One animated body, layer by layer: the clip or stride (animator), what a living body adds to it (posture), feet
// that stay where they are put (feet), and hands pinned to holds or a bow (pins). It works out how it travels from
// how its root is moved, so nothing has to tell it whether to walk or run.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { AnimName, Character, Landing, LimbTargets, Limp, LongStep, Span } from '../core/types';
import { type Build, heightScale } from './build';
import { Collapse } from './collapse';
import { Animator, type MoveSet, type Travel } from './motion/animator';
import { PLAYBACK } from './motion/clipTable';
import { Feet, type GroundAt } from './motion/feet';
import type { SolidAt } from './motion/limp';
import type { Lunge } from './motion/lunge';
import { Pose, Skeleton } from './motion/pose';
import { Posture } from './motion/posture';
import { Reel } from './motion/reel';
import { partOf } from './parts';
import { HandOut } from './handOut';
import { LimbPins } from './pins';
import { LOAD, Shouldered } from './shouldered';

const DEFAULT_FADE = 0.2;
/** Covering more than this in one frame is being put somewhere, not moving there, m and m/s. */
const TELEPORT = { least: 0.6, speed: 18 } as const;
/** The eyes, above the feet, m. */
const EYES = 1.58;
/** Acceleration beyond this is a jolt between frames, not something to lean into, m/s². */
const MAX_ACCEL = 24;
/** Clips that end with him dead on the ground. */
const DEATHS: ReadonlySet<AnimName> = new Set(['die', 'knockback']);
const NOTHING: SolidAt = () => false;
/** The way his face points, in his head's own frame, read off the body as it was made: looking straight ahead. */
function faceOf(root: Object3D): Vector3 {
  const head = root.getObjectByName('Head')!.getWorldQuaternion(new Quaternion());
  return new Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new Quaternion())).applyQuaternion(head.invert());
}

/** A blow of force 1 has him catch himself this far off, m, and a little farther for each more; no farther than the last. */
const CATCH = { from: 0.16, each: 0.08, most: 0.3 } as const;

/** The bones of the trunk above the pelvis, upward. */
const SPINE = ['spine_01', 'spine_02', 'spine_03', 'neck_01'];

const NOW = new Matrix4();
const CLIP_PELVIS = new Matrix4();
const PLACE = new Vector3();
const TURN = new Quaternion();
const ONE = new Vector3(1, 1, 1);
const LOOK = new Vector3();
const PUSH = new Vector3();
const NO_ACCEL = new Vector3();

export class AnimatedCharacter implements Character {
  private readonly animator: Animator;
  private readonly skeleton: Skeleton;
  private readonly posture: Posture;
  private readonly reel: Reel;
  private readonly feet: Feet | null;
  private readonly pins: LimbPins;
  private readonly pelvis: Object3D;
  private readonly shown = new Pose();
  private readonly travel: Travel = { left: 0, ahead: 0, up: 0 };
  private readonly last = new Vector3();
  private readonly velocity = new Vector3();
  private readonly accel = new Vector3();
  private readonly watched = new Vector3();
  private watching = false;
  private ground: GroundAt | null = null;
  private solid: SolidAt = NOTHING;
  private readonly collapse = new Collapse();
  private marching = 0;
  private lunging: Lunge | null = null;
  private footfall: ((foot: 'left' | 'right', speed: number) => void) | null = null;
  /** The sack he carries, made the first time he takes one up. */
  private load: Shouldered | null = null;
  /** His hand put out to someone, likewise. */
  private offered: HandOut | null = null;
  /** Metres in one unit of his pose's pelvis position. */
  private readonly unit: number;

  constructor(readonly root: Object3D, moves: MoveSet, private readonly build: Build) {
    root.updateMatrixWorld(true);
    this.pelvis = root.getObjectByName('pelvis')!;
    const parent = this.pelvis.parent!;
    const frame = root.getWorldQuaternion(new Quaternion()).invert().multiply(parent.getWorldQuaternion(TURN));
    const spine = SPINE.map((name) => root.getObjectByName(name)!.position.clone());
    this.unit = heightScale(root) * build.legRatio;
    this.posture = new Posture(frame, this.unit, spine, faceOf(root));
    this.reel = new Reel(frame, this.unit);
    this.skeleton = new Skeleton(root, build);
    this.feet = Feet.of(root, build.sole);
    if (this.feet) this.feet.stepped = (foot) => this.stepped(foot, this.speed);
    this.pins = new LimbPins(root);
    this.animator = new Animator(moves, build.stature, (foot) => this.stepped(foot, this.speed));
    this.last.copy(root.position);
  }

  play(name: AnimName, opts: { once?: boolean; fade?: number; at?: number } = {}): void {
    if (!DEATHS.has(name)) this.collapse.over();
    this.animator.play(name, opts.once ?? false, opts.fade ?? DEFAULT_FADE);
    if (opts.at !== undefined) this.animator.show(opts.at);
  }

  matchSpeed(metersPerSecond: number): void {
    this.marching = metersPerSecond;
  }

  shoulder(carrying: boolean, from?: Vector3): void {
    if (!carrying && !this.load) return;
    (this.load ??= new Shouldered(this.root)).set(carrying, from);
  }

  lowerLoad(): void {
    this.load?.lower();
  }

  loadAt(out: Vector3): boolean {
    return this.load?.at(out) ?? false;
  }

  holdOut(at: { x: number; y: number; z: number } | null, paper?: { x: number; y: number; z: number }): void {
    if (!at && !this.offered) return;
    (this.offered ??= new HandOut(this.root)).set(at, paper);
  }

  setLimbTargets(targets: LimbTargets | null): void {
    this.pins.targets = targets;
  }

  standOn(ground: GroundAt | null, solid: SolidAt = NOTHING): void {
    if (this.ground && !ground) this.feet?.forget();
    this.ground = ground;
    this.solid = solid;
  }

  onFootfall(listener: (foot: 'left' | 'right', speed: number) => void): void {
    this.footfall = listener;
  }

  get stridePhase(): number {
    return this.animator.stridePhase;
  }

  stepFrom(phase: number): void {
    this.animator.stepFrom(phase);
  }

  flinch(push: { x: number; z: number }, force: number, on?: Landing, met?: Vector3): void {
    const size = Math.hypot(push.x, push.z);
    if (size < 1e-6) return;
    const [x, z] = [push.x / size, push.z / size];
    this.collapse.struck({ x, z, force });
    const own = this.toOwn(PUSH.set(x, 0, z));
    if (!on) {
      this.posture.strike(own, force);
      return;
    }
    this.reel.strike(own, force, on);
    this.feet?.catch(x, z, Math.min(CATCH.most, CATCH.from + CATCH.each * force));
    // Steel on steel holds his blade where the two met; a blow on him ends the turning of his own cut onto a man.
    if (met) this.pins.meet(met);
    else this.pins.dropCut();
  }

  part(on: Landing, left: boolean): Vector3 {
    return partOf(this.root, on, left);
  }

  bladeSpan(): Span | null {
    return this.pins.span();
  }

  absorb(impact: number): void {
    this.posture.land(impact);
  }

  gather(left: number, of: number, into: AnimName): void {
    this.animator.gather(left, of, into);
  }

  lunge({ into, ...step }: LongStep): void {
    this.lunging = { ...step, leads: PLAYBACK[into]?.leads ?? 'left' };
  }

  get limp(): Limp | null { return this.collapse.limp; }

  lookAt(point: { x: number; y: number; z: number } | null): void {
    this.watching = point !== null;
    if (point) this.watched.set(point.x, point.y, point.z);
  }

  update(dt: number): void {
    if (dt <= 0 || this.collapse.update(dt)) return;
    this.measure(dt);
    const { animator, shown, root } = this;
    animator.update(dt, this.travel);
    const standing = animator.footing === 'standing' && !this.pins.holdsBody;
    // He leans into a start or a stop of his own, not into a blow that drives him, nor over a clip that leans itself.
    const crouch = animator.crouch + (this.load?.sink ?? 0) / this.unit;
    this.posture.update(dt, animator.reeling || animator.travels ? NO_ACCEL : this.accel, this.speed, this.gaze(), { standing, upright: animator.upright && !this.pins.hangs, headFree: animator.aboutHisWay, crouch });
    this.posture.apply(shown.copy(animator.pose));
    this.reel.update(dt);
    this.reel.apply(shown);
    this.skeleton.apply(shown);
    root.updateMatrixWorld(true);
    if (this.ground && this.feet) this.feet.plant(dt, this.ground, this.solid, this.beforePosture(), standing, this.speed, this.lunging, animator.fighting);
    this.lunging = null;
    this.pins.apply(dt, animator.atEase, animator.striding);
    this.load?.apply(dt, this.speed);
    this.offered?.apply(dt);
    if (this.ground && DEATHS.has(animator.name)) this.collapse.watch(dt, root, this.ground, this.solid);
  }

  private stepped(foot: 'left' | 'right', speed: number): void {
    if (this.load?.carrying) this.posture.land(LOAD.thud);
    this.footfall?.(foot, speed);
  }

  private get speed(): number {
    return Math.hypot(this.travel.left, this.travel.ahead);
  }

  /** How the root has moved since the last frame, in the body's own frame. */
  private measure(dt: number): void {
    const moved = PLACE.copy(this.root.position).sub(this.last);
    this.last.copy(this.root.position);
    if (moved.length() > Math.max(TELEPORT.least, TELEPORT.speed * dt)) {
      moved.set(0, 0, 0);
      this.velocity.set(0, 0, 0);
      this.feet?.forget();
    }
    moved.divideScalar(dt);
    this.toOwn(this.accel.copy(moved).sub(this.velocity).setY(0).divideScalar(dt).clampLength(0, MAX_ACCEL));
    this.velocity.copy(moved);
    this.toOwn(moved);
    this.travel.left = moved.x;
    this.travel.ahead = moved.z * (this.load?.cadence ?? 1) + this.marching;
    this.travel.up = moved.y;
  }

  /** World direction → the body's own frame (it only ever turns about the vertical). */
  private toOwn(v: Vector3): Vector3 {
    const [sin, cos] = [Math.sin(this.root.rotation.y), Math.cos(this.root.rotation.y)];
    return v.set(v.x * cos - v.z * sin, v.y, v.x * sin + v.z * cos);
  }

  /** What he watches, seen from his eyes; null when he is looking where he is going. */
  private gaze(): Vector3 | null {
    if (!this.watching || !this.animator.atEase) return null;
    LOOK.copy(this.watched).sub(this.root.position);
    LOOK.y -= EYES * this.build.stature;
    return this.toOwn(LOOK);
  }

  /** Takes points of the shown pose back to where the clip alone put them. */
  private beforePosture(): Matrix4 {
    const { pose } = this.animator;
    CLIP_PELVIS.compose(this.skeleton.hipsOf(pose, PLACE), TURN.fromArray(pose.rotations, 0), ONE).premultiply(this.pelvis.parent!.matrixWorld);
    return CLIP_PELVIS.multiply(NOW.copy(this.pelvis.matrixWorld).invert());
  }
}
