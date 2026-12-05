// Third-person spring-arm camera: mouse orbit, shoulder offset, smoothing, and pull-in when walls block it.
import { type PerspectiveCamera, Ray, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Input } from '../core/input';

export const CAMERA = {
  sensitivity: 0.0025,
  /** Pitch limits, radians; positive looks down on the player. */
  minPitch: -0.45,
  maxPitch: 1.1,
  defaultPitch: 0.25,
  /** The pivot this far from the player (a cutscene or teleport moved him) snaps instead of gliding through walls, m. */
  snapDistance: 2.5,
  distance: 4.2,
  runDistance: 4.8,
  pivotHeight: 1.55,
  shoulder: 0.55,
  /** Keep this far in front of whatever blocks the arm. */
  wallPadding: 0.35,
  /** The arm never shortens below this (it would be inside the wall); under `hideBelow` the lens is so close the model is hidden. */
  minDistance: 0.4,
  hideBelow: 0.5,
  /** The arm is swept as a corridor this wide on each side, so the lens clears nearby corners. */
  armSpread: 0.18,
  /** The lens keeps this far from any wall, lintel or beam: right up against one it sees only its face (a doorway just passed). */
  lensRadius: 0.6,
  /** In a room too tight for that, the lens settles for this much and the arm stays at least `closeEnough` long, m. */
  tightLensRadius: 0.3,
  closeEnough: 1.5,
  /** Below this arm length the aim drops toward the chest so head and hips both stay in the frame, m. */
  closeShot: 2.5,
  closeDrop: 0.2,
  /** The arm may be pitched down no further than this (rad) beyond what the mouse asked for, however tight the room. */
  maxArmPitch: 0.55,
  /** The view never points further down than this (rad), whatever the close-shot drop. */
  maxViewPitch: 0.6,
  swingRate: 5,
  /** An arm with less than this fraction of its reach free jumps to the chosen option instead of easing there. */
  stuckFraction: 0.5,
  shoulderRate: 8,
  /** Exponential smoothing rates, 1/s. Higher = snappier. */
  followRate: 12,
  armOutRate: 3,
} as const;

/**
 * Arm directions tried, cheapest first, when a wall or ceiling shortens the arm: [swing the arm round the player
 * (rad, toward open space), extra pitch (rad, + looks further down)]. Modest on purpose: the view stays near where
 * the player faces and never stares at the floor.
 */
export const ARM_OPTIONS: ReadonlyArray<readonly [swing: number, lift: number]> = [
  [0, 0], [0, 0.12], [0.4, 0], [-0.4, 0], [0, -0.15], [0.4, 0.12], [-0.4, 0.12], [0.8, 0], [-0.8, 0], [0.8, 0.12], [-0.8, 0.12],
  [1.2, 0], [-1.2, 0], [1.6, 0.12], [-1.6, 0.12],
];

/** An arm option in use: swing and lift from `ARM_OPTIONS`, and the shoulder it looks over (+1 right, -1 left, 0 straight behind). */
interface ArmChoice { swing: number; lift: number; side: number }
const SHOULDERS = [1, -1, 0] as const;

/** A wall the camera must stay in front of: a point on it, its outward normal, and the relief depth to clear. */
export interface WallPlane { x: number; z: number; nx: number; nz: number; clearance: number }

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

const HIT = new Vector3();
const TARGET = new Vector3();
const RIGHT = new Vector3();
const ORIGIN = new Vector3();
const BACK = new Vector3();
const SPREAD = new Vector3();
const SIDE = new Vector3();
const AIM = new Vector3();

/**
 * Distance along `ray` to the first box it enters within `maxDistance`, ignoring boxes the
 * ray starts inside of. Returns `maxDistance` when nothing is hit.
 */
export function firstHitDistance(ray: Ray, colliders: readonly Collider[], maxDistance: number): number {
  let nearest = maxDistance;
  for (const { box } of colliders) {
    if (box.containsPoint(ray.origin)) continue;
    if (ray.intersectBox(box, HIT)) nearest = Math.min(nearest, HIT.distanceTo(ray.origin));
  }
  return nearest;
}

export class SpringArmCamera {
  yaw: number;
  pitch: number = CAMERA.defaultPitch;
  private readonly pivot = new Vector3();
  private armLength: number = CAMERA.distance;
  /** The arm option in use (smoothed): swing round the player and extra pitch. */
  private swing = 0;
  private lift = 0;
  private wanted: ArmChoice = { swing: 0, lift: 0, side: 1 };
  /** Signed sideways offset of the camera from the pivot (negative: over the left shoulder). */
  private shoulder: number = CAMERA.shoulder;
  private readonly ray = new Ray();
  /** Colliders within reach of the arm this frame (the camera casts a couple of dozen rays; the world has ~1000 boxes). */
  private near: Collider[] = [];

  /** `overheads` are camera-only obstacles (awnings): the lens stays clear of them though a walker passes under. */
  constructor(
    private readonly camera: PerspectiveCamera, private readonly world: readonly Collider[], yaw: number,
    private readonly overheads: readonly Collider[] = [],
  ) {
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
    this.yaw -= x * CAMERA.sensitivity;
    this.pitch = clampPitch(this.pitch + y * CAMERA.sensitivity);
  }

  /** Jumps straight to the target with no smoothing (spawn, teleport). */
  snap(feet: Vector3): void {
    this.pivot.copy(feet).setY(feet.y + CAMERA.pivotHeight);
    this.armLength = CAMERA.distance;
    this.swing = 0;
    this.lift = 0;
    this.wanted = { swing: 0, lift: 0, side: 1 };
    this.place(CAMERA.distance, 1, 1);
  }

  /** Keeps the lens in front of a facade (its relief and a stand-off), still looking at the climber when that moves it. */
  private standOff(wall: WallPlane): void {
    const before = SPREAD.copy(this.camera.position);
    keepInFront(this.camera.position, wall);
    if (before.distanceToSquared(this.camera.position) > 1e-6) {
      this.camera.lookAt(AIM.copy(this.pivot).addScaledVector(RIGHT.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), -this.shoulder * 0.5));
    }
  }

  /** Straight behind `yaw` at the default pitch, with no smoothing (a cutscene has just handed control back). */
  reseat(feet: Vector3, yaw: number): void {
    this.yaw = yaw;
    this.pitch = CAMERA.defaultPitch;
    this.snap(feet);
  }

  /** `lift` raises the focus above the usual chest height (climbing: look toward the next hold). */
  update(dt: number, feet: Vector3, running: boolean, lift = 0, wall?: WallPlane): void {
    const target = TARGET.set(feet.x, feet.y + CAMERA.pivotHeight + lift, feet.z);
    if (this.pivot.distanceTo(target) > CAMERA.snapDistance) this.snap(feet);
    // The pivot follows quickly in height so a falling climber is not left behind (and run over) by the lens.
    this.pivot.x += (target.x - this.pivot.x) * smoothing(CAMERA.followRate, dt);
    this.pivot.z += (target.z - this.pivot.z) * smoothing(CAMERA.followRate, dt);
    this.pivot.y += (target.y - this.pivot.y) * smoothing(CAMERA.followRate * 2, dt);
    this.place(running ? CAMERA.runDistance : CAMERA.distance, smoothing(CAMERA.armOutRate, dt), dt);
    // Facade balconies and panels stand proud of the wall and are not in the collision boxes.
    if (wall) this.standOff(wall);
  }

  /** Unit vector from the player toward a lens at (`yaw`, `pitch`) round them. */
  private armDirection(yaw: number, pitch: number): Vector3 {
    return BACK.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  /** Clear distance along the arm for a camera at (`yaw`, `pitch`), swept as a corridor, less the wall padding. */
  private armClearance(origin: Vector3, yaw: number, pitch: number, wanted: number): number {
    const back = this.armDirection(yaw, pitch);
    const side = RIGHT.set(Math.cos(yaw), 0, -Math.sin(yaw));
    let free = wanted + CAMERA.wallPadding;
    for (const offset of [0, CAMERA.armSpread, -CAMERA.armSpread]) {
      this.ray.set(SPREAD.copy(origin).addScaledVector(side, offset), back);
      free = Math.min(free, firstHitDistance(this.ray, this.near, free));
    }
    return free - CAMERA.wallPadding;
  }

  /**
   * The arm no longer than `length` that puts the lens clear of walls (stepping in toward the player). In a room so
   * tight that this leaves a very short arm, a smaller margin is used so the player is not shrunk to a close-up.
   */
  private shortenUntilLensClear(origin: Vector3, back: Vector3, length: number): number {
    const roomy = this.stepIn(origin, back, length, CAMERA.lensRadius);
    if (roomy >= Math.min(length, CAMERA.closeEnough)) return roomy;
    return Math.max(roomy, this.stepIn(origin, back, length, CAMERA.tightLensRadius));
  }

  private stepIn(origin: Vector3, back: Vector3, length: number, radius: number): number {
    let arm = length;
    while (arm > CAMERA.minDistance && this.lensTouches(SPREAD.copy(origin).addScaledVector(back, arm), radius)) arm -= 0.2;
    return Math.max(CAMERA.minDistance, arm);
  }

  private lensTouches(point: Vector3, radius: number): boolean {
    for (const { box } of this.near) {
      if (point.x > box.min.x - radius && point.x < box.max.x + radius
        && point.y > box.min.y - radius && point.y < box.max.y + radius
        && point.z > box.min.z - radius && point.z < box.max.z + radius) return true;
    }
    return false;
  }

  /** How far toward a lens `reach` along `back` from `origin` the line of sight from the head stays clear (less the padding). */
  private sightClearance(origin: Vector3, back: Vector3, reach: number): number {
    const lens = SPREAD.copy(origin).addScaledVector(back, reach).sub(this.pivot);
    const length = lens.length();
    if (length < 1e-4) return reach;
    this.ray.set(this.pivot, lens.divideScalar(length));
    const free = firstHitDistance(this.ray, this.near, length + CAMERA.wallPadding) - CAMERA.wallPadding;
    return free >= length ? reach : reach * Math.max(0, free) / length;
  }

  /** The line from the head to the lens (not just the arm) must be free: a corner beside the player can still cut it. */
  private clearLineOfSight(): void {
    const toLens = SIDE.copy(this.camera.position).sub(this.pivot);
    const length = toLens.length();
    if (length < 1e-4) return;
    this.ray.set(this.pivot, toLens.divideScalar(length));
    const free = firstHitDistance(this.ray, this.near, length + CAMERA.wallPadding) - CAMERA.wallPadding;
    if (free >= length) return;
    const shorter = Math.max(CAMERA.minDistance, free);
    this.camera.position.copy(this.pivot).addScaledVector(this.ray.direction, shorter);
    this.armLength = Math.min(this.armLength, shorter);
  }

  private gatherNear(reach: number): void {
    this.near.length = 0;
    this.collectNear(this.world, reach);
    this.collectNear(this.overheads, reach);
  }

  private collectNear(list: readonly Collider[], reach: number): void {
    for (const c of list) {
      if (this.pivot.x < c.box.min.x - reach || this.pivot.x > c.box.max.x + reach) continue;
      if (this.pivot.z < c.box.min.z - reach || this.pivot.z > c.box.max.z + reach) continue;
      this.near.push(c);
    }
  }

  /** The pitch (rad, + looks down) an option gives: the mouse's plus the lift, capped (but never below what the mouse asked for). */
  private pitchFor(lift: number): number {
    return Math.max(this.pitch, Math.min(CAMERA.maxArmPitch, this.pitch + lift));
  }

  private place(wanted: number, outBlend: number, dt: number): void {
    this.gatherNear(wanted + CAMERA.shoulder + CAMERA.wallPadding + 1);
    this.viewSideNow += (this.viewSide - this.viewSideNow) * (dt >= 1 ? 1 : smoothing(CAMERA.swingRate, dt));
    this.wanted = this.chooseOption(wanted);
    const blend = dt >= 1 ? 1 : smoothing(CAMERA.swingRate, dt);
    this.approach(this.wanted, blend, dt);
    let { yaw, pitch, origin, free } = this.arm(wanted);
    // Easing toward the new choice would squeeze the lens against a wall on the way (a doorway just passed): jump there.
    if (free < wanted * CAMERA.stuckFraction && !this.sameAsWanted()) {
      this.approach(this.wanted, 1, 1);
      ({ yaw, pitch, origin, free } = this.arm(wanted));
    }
    const back = this.armDirection(yaw, pitch);
    const allowed = this.shortenUntilLensClear(origin, back, Math.max(CAMERA.minDistance, Math.min(wanted, free)));
    // Pull in instantly so walls never cover the player; ease back out.
    this.armLength = allowed < this.armLength ? allowed : this.armLength + (allowed - this.armLength) * outBlend;
    this.camera.position.copy(origin).addScaledVector(back, this.armLength);
    this.clearLineOfSight();
    this.aim(back);
  }

  /** Moves the smoothed arm state toward `choice` (`blend` of the way; the shoulder squeezes in at once, never out). */
  private approach(choice: ArmChoice, blend: number, dt: number): void {
    this.swing += (choice.swing - this.swing) * blend;
    this.lift += (choice.lift - this.lift) * blend;
    const goal = choice.side * CAMERA.shoulder;
    const squeezing = Math.abs(goal) < Math.abs(this.shoulder) && goal * this.shoulder >= 0;
    this.shoulder = squeezing || dt >= 1 ? goal : this.shoulder + (goal - this.shoulder) * smoothing(CAMERA.shoulderRate, dt);
  }

  /** The arm as it is right now: where it starts, its angles, and how far it can reach. */
  private arm(wanted: number): { yaw: number; pitch: number; origin: Vector3; free: number } {
    const yaw = this.yaw + this.swing + this.viewSideNow;
    const pitch = this.pitchFor(this.lift);
    const origin = this.originAt(yaw, this.shoulder);
    return { yaw, pitch, origin, free: this.armClearance(origin, yaw, pitch, wanted) };
  }

  private sameAsWanted(): boolean {
    return Math.abs(this.swing - this.wanted.swing) < 1e-3 && Math.abs(this.lift - this.wanted.lift) < 1e-3
      && Math.abs(this.shoulder - this.wanted.side * CAMERA.shoulder) < 1e-3;
  }

  /** Where the arm starts for a camera round the player at `yaw`, `shoulder` m to the right of the head (negative: left). */
  private originAt(yaw: number, shoulder: number): Vector3 {
    return ORIGIN.set(this.pivot.x - Math.cos(yaw) * shoulder, this.pivot.y, this.pivot.z + Math.sin(yaw) * shoulder);
  }

  /**
   * The first arm option (swing round the player, extra pitch, which shoulder) that leaves most of the arm free,
   * trying the right shoulder, then the left, then straight behind; the current choice is kept while it still
   * does, so the view does not flicker.
   */
  private chooseOption(wanted: number): ArmChoice {
    const enough = wanted * 0.85;
    const fits = (c: ArmChoice): number => {
      const yaw = this.yaw + this.viewSideNow + c.swing;
      const pitch = this.pitchFor(c.lift);
      const origin = this.originAt(yaw, c.side * CAMERA.shoulder);
      const reach = this.armClearance(origin, yaw, pitch, wanted);
      // The line from the head to that lens can still be cut by something beside the arm (a trunk, a pillar).
      return Math.min(reach, this.sightClearance(origin, this.armDirection(yaw, pitch), reach));
    };
    if (fits(this.wanted) >= enough) return this.wanted;
    let best: ArmChoice = { swing: 0, lift: 0, side: 1 };
    let bestFree = -1;
    for (const [swing, lift] of ARM_OPTIONS) {
      for (const side of SHOULDERS) {
        const choice = { swing, lift, side };
        const free = fits(choice);
        if (free >= enough) return choice;
        if (free > bestFree + 1e-3) { best = choice; bestFree = free; }
      }
    }
    return best;
  }

  /** Looks along the arm (the player sits to one side over the shoulder); a close shot aims at the chest so head and hips both fit. */
  private aim(back: Vector3): void {
    const close = Math.min(1, Math.max(0, (CAMERA.closeShot - this.armLength) / (CAMERA.closeShot - 1)));
    const target = AIM.copy(this.camera.position).addScaledVector(back, -1);
    const room = Math.max(0, Math.tan(CAMERA.maxViewPitch) - Math.tan(Math.asin(Math.min(1, Math.max(-1, back.y)))));
    target.y -= Math.min(room, (CAMERA.closeDrop * close) / this.armLength);
    this.camera.lookAt(target);
  }
}
