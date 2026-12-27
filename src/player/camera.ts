// Third-person spring-arm camera: mouse orbit, shoulder offset, smoothing, pull-in when something blocks the arm,
// and a wider framing in a fight that keeps the threats in view. Where the lens may go is worked out in lensPath.ts.
import { Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Input } from '../core/input';
import { settings } from '../core/settings';
import { CAMERA } from './cameraTuning';
import { DUEL_VIEW, DuelView } from './duelView';
import type { LensGrid } from './lensGrid';
import { type ArmChoice, LensPath, PLAIN_ARM, type WallPlane } from './lensPath';
import type { Shot } from '../core/types';
import { smoothing, turnToward, wrapAngle, yawOf } from './locomotion';

export { CAMERA } from './cameraTuning';
export { firstHitDistance, keepInFront, type WallPlane } from './lensPath';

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
  /** A movement key is held: the way it points must not turn under his finger. */
  steering?: boolean;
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
const LOOKING = new Matrix4();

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
  /** A glance: seconds left of it and what it watches (nothing: the man from his side). */
  private glanceFor = 0;
  private glanceAt: Vector3 | null = null;
  /** A shot set up for the glance: where the lens goes, how it is turned, and how far it has gone over to it, 0..1. */
  private framing = false;
  private readonly shotEye = new Vector3();
  private readonly shotTurn = new Quaternion();
  private readonly goalEye = new Vector3();
  private readonly goalTurn = new Quaternion();
  private framed = 0;
  /** How far round the glance has brought the view, rad, and how far up off him the eyes have gone, 0..1. */
  private aside = 0;
  private up = 0;
  /** His hand ended the last glance, so the view gets out of its way quickly. */
  private takenBack = false;

  constructor(private readonly camera: PerspectiveCamera, world: readonly Collider[], yaw: number, drawn: LensGrid | null = null) {
    this.path = new LensPath(world, drawn);
    this.yaw = yaw;
  }

  /** Seconds since the mouse last moved the camera. */
  sinceLook = Infinity;
  /** Where the lens sits round the player (rad, + toward his right) without turning his controls: climbing shows both arms. */
  viewSide = 0;
  private viewSideNow = 0;
  /** A single guard before him is seen beside him, not behind his back. */
  private readonly duel = new DuelView();
  /** Where the man he fights stands. */
  private readonly rival = new Vector3();
  /** How far the mouse turned the view this frame, rad. */
  private turned = 0;

  /** True when walls force the lens so close to the head that the model should be hidden. */
  get tooClose(): boolean {
    return this.camera.position.distanceTo(this.pivot) < CAMERA.hideBelow;
  }

  /** Applies this frame's mouse movement to the orbit angles. */
  look(input: Input, dt: number): void {
    const { x, y } = input.mouseDelta();
    this.sinceLook = x !== 0 || y !== 0 ? 0 : this.sinceLook + dt;
    if (this.sinceLook === 0 && this.glanceFor > 0) {
      this.glanceFor = 0;
      this.takenBack = true;
    }
    const sensitivity = CAMERA.sensitivity * settings.values.sensitivity;
    this.turned = x * sensitivity;
    this.yaw -= this.turned;
    this.pitch = clampPitch(this.pitch + y * sensitivity + (this.sinceLook === 0 ? this.duel.handOver() : 0));
  }

  /**
   * Turns for `seconds` to watch `at`, or goes to stand as `shot` has it, or without either sees him from one side, then
   * comes back. A move of the mouse ends it, and the keys go by `yaw` all along.
   */
  glance(seconds: number, at: Vector3 | null = null, shot: Shot | null = null): void {
    this.glanceFor = seconds;
    this.glanceAt = at;
    this.framing = shot !== null;
    if (shot) this.compose(shot);
    this.takenBack = false;
  }

  /** Moves a shot that is still on to another; one the mouse has ended stays ended. */
  reframe(shot: Shot): void {
    if (this.framing && this.glanceFor > 0) this.compose(shot);
  }

  /** From the arm's end it goes straight to the shot; from another shot it glides over. */
  private compose({ eye, at }: Shot): void {
    this.goalEye.copy(eye);
    this.goalTurn.setFromRotationMatrix(LOOKING.lookAt(eye, at, this.camera.up));
    if (this.framed >= 1e-3) return;
    this.shotEye.copy(this.goalEye);
    this.shotTurn.copy(this.goalTurn);
  }

  /** Jumps straight to the target with no smoothing (spawn, teleport). */
  snap(feet: Vector3): void {
    this.glanceFor = this.aside = this.up = this.framed = 0;
    this.glanceAt = null;
    this.framing = false;
    this.feet.copy(feet);
    this.pivot.copy(feet).setY(feet.y + CAMERA.pivotHeight);
    this.lean.set(0, 0, 0);
    this.armLength = this.wantedLength = CAMERA.distance;
    this.wanted = PLAIN_ARM;
    this.duel.reset();
    this.surround(null);
    this.place(1, 1, 1);
  }

  /** Straight behind `yaw` at the default pitch, with no smoothing (a cutscene has just handed control back). */
  reseat(feet: Vector3, yaw: number): void {
    this.yaw = yaw;
    this.pitch = CAMERA.defaultPitch;
    this.snap(feet);
  }

  update(dt: number, { feet, running, lift = 0, wall, fight = null, steering = false }: CameraSubject): void {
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
    this.surround(wall ?? null);
    this.turnToGlance(dt);
    if (fight?.lock) this.rival.set(fight.lock.x, feet.y, fight.lock.z);
    this.yaw = this.duel.update(dt, this.yaw, {
      toward: running || wall || !fight ? null : duelWith(feet, fight), sinceLook: this.sinceLook, turned: this.turned, steering, room: this.roomAt,
    });
    this.place(smoothing(CAMERA.armOutRate, dt), smoothing(CAMERA.swingRate, dt),
      smoothing(this.wanted.side === this.path.over ? CAMERA.shoulderDrift : CAMERA.shoulderRate, dt));
    // Facade balconies and panels stand proud of the wall and are not in the collision boxes.
    if (wall) this.standOff();
    this.unseenFor = this.path.chestHidden(this.camera.position) ? this.unseenFor + dt : 0;
    this.path.unseen(this.unseenFor);
    this.frame(dt);
  }

  /** Takes the lens over to a shot that is set up, and back to the arm's end after it. */
  private frame(dt: number): void {
    const to = this.framing && this.glanceFor > 0 ? 1 : 0;
    this.framed += (to - this.framed) * smoothing(this.takenBack ? CAMERA.takeBackRate : CAMERA.asideRate, dt);
    if (this.framed < 1e-3) return;
    const glide = smoothing(CAMERA.asideRate, dt);
    this.shotEye.lerp(this.goalEye, glide);
    this.shotTurn.slerp(this.goalTurn, glide);
    this.camera.position.lerp(this.shotEye, this.framed);
    this.camera.quaternion.slerp(this.shotTurn, this.framed);
  }

  /** Share of the arm that would be free, with him in sight, if the view looked along `yaw`. */
  private readonly roomAt = (yaw: number, side: number): number => (
    this.path.room(this.pivot, yaw, this.pitchFor(0), this.wantedLength, -side * CAMERA.shoulder, this.rival));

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
    if (lock && this.sinceLook > CAMERA.fightLookIdle && duelWith(feet, { lock, threats }) === null) {
      const toward = yawOf(lock.x - feet.x, lock.z - feet.z);
      const off = wrapAngle(toward - this.yaw);
      if (Math.abs(off) > CAMERA.fightView) {
        this.yaw = turnToward(this.yaw, toward - Math.sign(off) * CAMERA.fightView, CAMERA.fightTurn * dt);
      }
    }
    return Math.min(CAMERA.maxFightDistance, CAMERA.fightDistance + spread * CAMERA.fightSpread);
  }

  /** Keeps the lens in front of a facade (its relief and a stand-off), still looking at the climber when that moves it. */
  private standOff(): void {
    const { x, z } = this.camera.position;
    this.path.standClear(this.camera.position);
    if (Math.abs(this.camera.position.x - x) + Math.abs(this.camera.position.z - z) < 1e-3) return;
    this.camera.lookAt(AIM.set(this.pivot.x + Math.cos(this.yaw) * this.shoulder * 0.5, this.pivot.y, this.pivot.z - Math.sin(this.yaw) * this.shoulder * 0.5));
  }

  /** Eases the view round to a glance, and back again after it. */
  private turnToGlance(dt: number): void {
    this.glanceFor = Math.max(0, this.glanceFor - dt);
    const at = this.glanceFor > 0 ? this.glanceAt : null;
    let round = this.glanceFor > 0 && !this.framing ? CAMERA.aside : 0;
    if (at) round = wrapAngle(yawOf(at.x - this.pivot.x, at.z - this.pivot.z) - (this.view - this.aside));
    const blend = smoothing(this.takenBack ? CAMERA.takeBackRate : CAMERA.asideRate, dt);
    this.aside += (round - this.aside) * blend;
    this.up += ((at ? CAMERA.glanceUp : 0) - this.up) * blend;
  }

  /** The pitch (+ looks down) an option gives: the mouse's plus the lift, within limits that never undo the mouse's own. */
  private readonly pitchFor = (lift: number): number => {
    const pitch = this.pitch + this.duel.raised;
    return lift < 0 ? Math.min(pitch, Math.max(CAMERA.minArmPitch, pitch + lift)) : Math.max(pitch, Math.min(CAMERA.maxArmPitch, pitch + lift));
  };

  /** Takes in what stands round him, for this frame's sweeps. */
  private surround(wall: WallPlane | null): void {
    this.path.gather(this.pivot, this.wantedLength + 1.5, this.feet, this.lean, wall);
    this.pivot.y = this.path.underCeiling(this.pivot.x, this.feet.y + 0.6, this.pivot.z, this.pivot.y);
  }

  /** Puts the lens at the end of the arm; the blends are how far each eased value moves this frame (1: all the way). */
  private place(outBlend: number, swingBlend: number, shoulderBlend: number): void {
    const wanted = this.wantedLength;
    this.path.over = this.duel.over;
    this.viewSideNow += (this.viewSide - this.viewSideNow) * swingBlend;
    this.wanted = this.path.choose(this.pivot, this.view, this.pitchFor, this.wanted, wanted);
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

  /** The way the picture looks before the arm swings round an obstacle; the keys go by `yaw` alone. */
  private get view(): number {
    return this.yaw + this.duel.off + this.viewSideNow + this.aside;
  }

  /** The lens would not see him from `along` the arm as it stands. */
  private hiddenAt(along: number): boolean {
    return this.path.chestHidden(this.path.lensAt(this.pivot, TO_LENS, along, LENS));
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
    const yaw = this.view + this.swing;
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
    // A glance lifts the eyes off him to what it watches; the lens stays where it is, clear of the ground.
    if (this.up > 0 && this.glanceAt) {
      OFF.copy(this.glanceAt).setY(this.glanceAt.y + CAMERA.chest).sub(lens).setLength(depth).add(lens);
      AIM.lerp(OFF, this.up);
    }
    this.camera.lookAt(AIM);
  }
}

/** Direction to the guard he fights man to man, if there is one near. */
function duelWith(feet: Vector3, { lock, threats }: FightView): number | null {
  if (!lock || threats.length !== 1) return null;
  const [x, z] = [lock.x - feet.x, lock.z - feet.z];
  return Math.hypot(x, z) < DUEL_VIEW.range ? yawOf(x, z) : null;
}
