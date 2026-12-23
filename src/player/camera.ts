// Third-person spring-arm camera: mouse orbit, shoulder offset, smoothing, pull-in when something blocks the arm,
// and a wider framing in a fight that keeps the threats in view. Where the lens may go is worked out in lensPath.ts.
import { type PerspectiveCamera, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Input } from '../core/input';
import { settings } from '../core/settings';
import { CAMERA } from './cameraTuning';
import type { LensGrid } from './lensGrid';
import { type ArmChoice, LensPath, PLAIN_ARM } from './lensPath';
import { turnToward, wrapAngle, yawOf } from './locomotion';

export { CAMERA } from './cameraTuning';
export { firstHitDistance } from './lensPath';

/** A wall the camera must stay in front of: a point on it, its outward normal, and the relief depth to clear. */
export interface WallPlane { x: number; z: number; nx: number; nz: number; clearance: number }

/** What a fight wants framed: the locked enemy and everyone else in it (ground points). */
export interface FightView { lock: { x: number; z: number } | null; threats: ReadonlyArray<{ x: number; z: number }> }

/** What the camera follows this frame. */
export interface CameraSubject {
  feet: Vector3;
  running: boolean;
  /** Raises the focus above the usual chest height (climbing: look toward the next hold). */
  lift?: number;
  wall?: WallPlane;
  fight?: FightView | null;
}

/** Pushes `position` out along the wall's normal until it is `clearance` in front of the wall plane. */
export function keepInFront(position: Vector3, wall: WallPlane): void {
  const shortfall = wall.clearance - ((position.x - wall.x) * wall.nx + (position.z - wall.z) * wall.nz);
  if (shortfall > 0) position.x += wall.nx * shortfall, position.z += wall.nz * shortfall;
}

/** Exponential smoothing factor for a rate over a frame. */
export function smoothing(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

export function clampPitch(pitch: number): number {
  return Math.min(CAMERA.maxPitch, Math.max(CAMERA.minPitch, pitch));
}

const TARGET = new Vector3();
const TO_LENS = new Vector3();
const LENS = new Vector3();
const VIEW = new Vector3();
const AIM = new Vector3();
const OFF = new Vector3();

export class SpringArmCamera {
  yaw: number;
  pitch: number = CAMERA.defaultPitch;
  private readonly pivot = new Vector3();
  /** Where his feet are this frame: the view frames his body, not the pivot that trails behind it in a fall. */
  private readonly feet = new Vector3();
  /** The pivot's lean toward the enemies in a fight (ground plane), eased. */
  private readonly lean = new Vector3();
  private armLength: number = CAMERA.distance;
  private wantedLength: number = CAMERA.distance;
  /** The arm option in use, eased: swing round the player, extra pitch, and the signed shoulder offset (negative: left). */
  private swing = 0;
  private lift = 0;
  private shoulder: number = CAMERA.shoulder;
  private wanted: ArmChoice = PLAIN_ARM;
  private readonly path: LensPath;
  /** Seconds something has stood between the lens and his chest. */
  private unseenFor = 0;

  constructor(private readonly camera: PerspectiveCamera, world: readonly Collider[], yaw: number, drawn: LensGrid | null = null) {
    this.path = new LensPath(world, drawn);
    this.yaw = yaw;
  }

  /** Seconds since the mouse last moved the camera. */
  sinceLook = Infinity;
  /** Where the lens sits round the player (rad, + toward his right) without turning his controls: climbing shows both arms. */
  viewSide = 0;
  private viewSideNow = 0;

  /** True when walls force the lens so close to the head that the model should be hidden. */
  get tooClose(): boolean {
    return this.camera.position.distanceTo(this.pivot) < CAMERA.hideBelow;
  }

  /** Applies this frame's mouse movement to the orbit angles. */
  look(input: Input, dt: number): void {
    const { x, y } = input.mouseDelta();
    this.sinceLook = x !== 0 || y !== 0 ? 0 : this.sinceLook + dt;
    const sensitivity = CAMERA.sensitivity * settings.values.sensitivity;
    this.yaw -= x * sensitivity;
    this.pitch = clampPitch(this.pitch + y * sensitivity);
  }

  /** Jumps straight to the target with no smoothing (spawn, teleport). */
  snap(feet: Vector3): void {
    this.feet.copy(feet);
    this.pivot.copy(feet).setY(feet.y + CAMERA.pivotHeight);
    this.lean.set(0, 0, 0);
    this.armLength = this.wantedLength = CAMERA.distance;
    this.wanted = PLAIN_ARM;
    this.place(1, 1, 1);
  }

  /** Straight behind `yaw` at the default pitch, with no smoothing (a cutscene has just handed control back). */
  reseat(feet: Vector3, yaw: number): void {
    this.yaw = yaw;
    this.pitch = CAMERA.defaultPitch;
    this.snap(feet);
  }

  update(dt: number, { feet, running, lift = 0, wall, fight = null }: CameraSubject): void {
    this.feet.copy(feet);
    const target = TARGET.set(feet.x, feet.y + CAMERA.pivotHeight + lift, feet.z);
    if (this.pivot.distanceTo(target) > CAMERA.snapDistance) this.snap(feet);
    // The pivot follows quickly in height so a falling climber is not left behind (and run over) by the lens.
    this.pivot.x += (target.x - this.pivot.x) * smoothing(CAMERA.followRate, dt);
    this.pivot.z += (target.z - this.pivot.z) * smoothing(CAMERA.followRate, dt);
    this.pivot.y += (target.y - this.pivot.y) * smoothing(CAMERA.followRate * 2, dt);
    const length = fight ? this.frameFight(dt, feet, fight) : running ? CAMERA.runDistance : CAMERA.distance;
    if (!fight) this.lean.multiplyScalar(1 - smoothing(CAMERA.leanRate, dt));
    this.wantedLength += (length - this.wantedLength) * smoothing(CAMERA.distanceRate, dt);
    this.place(smoothing(CAMERA.armOutRate, dt), smoothing(CAMERA.swingRate, dt), smoothing(CAMERA.shoulderRate, dt));
    // Facade balconies and panels stand proud of the wall and are not in the collision boxes.
    if (wall) this.standOff(wall);
    this.unseenFor = this.path.chestHidden(this.camera.position) ? this.unseenFor + dt : 0;
    this.path.unseen(this.unseenFor);
  }

  /** Leans the pivot toward the enemies, turns an idle view onto the locked one, and returns how far back to stand. */
  private frameFight(dt: number, feet: Vector3, { lock, threats }: FightView): number {
    OFF.set(0, 0, 0);
    let spread = 0;
    for (const t of threats) {
      OFF.x += (t.x - feet.x) / threats.length;
      OFF.z += (t.z - feet.z) / threats.length;
    }
    for (const t of threats) spread = Math.max(spread, Math.hypot(t.x - feet.x - OFF.x, t.z - feet.z - OFF.z));
    OFF.multiplyScalar(CAMERA.fightLean).clampLength(0, CAMERA.maxFightLean);
    this.lean.lerp(OFF, smoothing(CAMERA.leanRate, dt));
    if (lock && this.sinceLook > CAMERA.fightLookIdle) {
      const toward = yawOf(lock.x - feet.x, lock.z - feet.z);
      const off = wrapAngle(toward - this.yaw);
      if (Math.abs(off) > CAMERA.fightView) {
        this.yaw = turnToward(this.yaw, toward - Math.sign(off) * CAMERA.fightView, CAMERA.fightTurn * dt);
      }
    }
    return Math.min(CAMERA.maxFightDistance, CAMERA.fightDistance + spread * CAMERA.fightSpread);
  }

  /** Keeps the lens in front of a facade (its relief and a stand-off), still looking at the climber when that moves it. */
  private standOff(wall: WallPlane): void {
    const { x, z } = this.camera.position;
    keepInFront(this.camera.position, wall);
    if (Math.abs(this.camera.position.x - x) + Math.abs(this.camera.position.z - z) < 1e-3) return;
    this.camera.lookAt(AIM.set(this.pivot.x + Math.cos(this.yaw) * this.shoulder * 0.5, this.pivot.y, this.pivot.z - Math.sin(this.yaw) * this.shoulder * 0.5));
  }

  /** The pitch (+ looks down) an option gives: the mouse's plus the lift, within limits that never undo the mouse's own. */
  private readonly pitchFor = (lift: number): number => (lift < 0
    ? Math.min(this.pitch, Math.max(CAMERA.minArmPitch, this.pitch + lift))
    : Math.max(this.pitch, Math.min(CAMERA.maxArmPitch, this.pitch + lift)));

  /** Puts the lens at the end of the arm; the blends are how far each eased value moves this frame (1: all the way). */
  private place(outBlend: number, swingBlend: number, shoulderBlend: number): void {
    const wanted = this.wantedLength;
    this.path.gather(this.pivot, wanted + 1.5, this.feet, this.lean);
    this.pivot.y = this.path.underCeiling(this.pivot.x, this.feet.y + 0.6, this.pivot.z, this.pivot.y);
    this.viewSideNow += (this.viewSide - this.viewSideNow) * swingBlend;
    this.wanted = this.path.choose(this.pivot, this.yaw + this.viewSideNow, this.pitchFor, this.wanted, wanted);
    this.ease(swingBlend, shoulderBlend);
    let arm = this.stretch(wanted);
    // Easing toward a view that shows him must not drag him through more that do not.
    const cuts = this.path.lost && this.hiddenAt(Math.min(arm.allowed, this.armLength));
    if (!this.settled && (cuts || arm.allowed < arm.distance * CAMERA.cutBelow)) {
      this.ease(1, 1);
      arm = this.stretch(wanted);
    }
    // Pull in at once so nothing covers the player; ease back out.
    this.armLength += (arm.allowed - this.armLength) * (cuts || arm.allowed < this.armLength ? 1 : outBlend);
    this.camera.position.copy(this.pivot).addScaledVector(TO_LENS, this.armLength);
    this.aim(arm.yaw, arm.pitch);
  }

  /** The lens would not see him from `along` the arm as it stands. */
  private hiddenAt(along: number): boolean {
    return this.path.chestHidden(LENS.copy(this.pivot).addScaledVector(TO_LENS, along));
  }

  /** Moves the arm in use toward the chosen option. */
  private ease(swingBlend: number, shoulderBlend: number): void {
    this.swing += (this.wanted.swing - this.swing) * swingBlend;
    this.lift += (this.wanted.lift - this.lift) * swingBlend;
    this.shoulder += (this.wanted.side * CAMERA.shoulder - this.shoulder) * shoulderBlend;
  }

  /** The arm in use has reached the chosen option. */
  private get settled(): boolean {
    return Math.abs(this.swing - this.wanted.swing) + Math.abs(this.lift - this.wanted.lift)
      + Math.abs(this.shoulder - this.wanted.side * CAMERA.shoulder) < 0.05;
  }

  /** The arm as it stands: its angles, its full length (its direction is left in TO_LENS) and how much of it is free. */
  private stretch(wanted: number): { yaw: number; pitch: number; distance: number; allowed: number } {
    const yaw = this.yaw + this.viewSideNow + this.swing;
    const pitch = this.pitchFor(this.lift);
    const distance = this.path.toLens(yaw, pitch, wanted, this.shoulder, TO_LENS);
    return { yaw, pitch, distance, allowed: this.path.reach(this.pivot, TO_LENS, distance) };
  }

  /** Looks along the arm (the player sits to one side), turned toward him when a short arm would lose him at the edge. */
  private aim(yaw: number, pitch: number): void {
    const view = Math.min(CAMERA.maxViewPitch, pitch);
    const flat = Math.cos(view);
    VIEW.set(Math.sin(yaw) * flat, -Math.sin(view), Math.cos(yaw) * flat);
    const lens = this.camera.position;
    AIM.copy(this.feet).setY(this.feet.y + CAMERA.chest);
    const depth = Math.max(0.3, OFF.subVectors(AIM, lens).dot(VIEW));
    // How far his chest is from the middle of the view, at his distance.
    OFF.addScaledVector(VIEW, -depth);
    const off = OFF.length();
    const excess = Math.max(0, off - depth * CAMERA.framing);
    AIM.copy(lens).addScaledVector(VIEW, depth);
    if (off > 1e-4) AIM.addScaledVector(OFF, excess / off);
    this.camera.lookAt(AIM);
  }
}
