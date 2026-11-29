// Third-person spring-arm camera: mouse orbit, shoulder offset, smoothing, and pull-in when walls block it.
import { type PerspectiveCamera, Ray, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { Input } from '../core/input';

export const CAMERA = {
  sensitivity: 0.0025,
  /** Pitch limits, radians; positive looks down on the player. */
  minPitch: -0.45,
  maxPitch: 1.1,
  distance: 4.2,
  runDistance: 4.8,
  pivotHeight: 1.55,
  shoulder: 0.55,
  /** Keep this far in front of whatever blocks the arm. */
  wallPadding: 0.25,
  minDistance: 0.6,
  /** Exponential smoothing rates, 1/s. Higher = snappier. */
  followRate: 12,
  armOutRate: 3,
} as const;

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
const FORWARD = new Vector3();
const RIGHT = new Vector3();
const ORIGIN = new Vector3();
const BACK = new Vector3();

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
  pitch = 0.25;
  private readonly pivot = new Vector3();
  private armLength: number = CAMERA.distance;
  private readonly ray = new Ray();

  constructor(private readonly camera: PerspectiveCamera, private readonly colliders: readonly Collider[], yaw: number) {
    this.yaw = yaw;
  }

  /** Seconds since the mouse last moved the camera. */
  sinceLook = Infinity;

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
    this.place(CAMERA.distance, 1);
  }

  /** `lift` raises the focus above the usual chest height (climbing: look toward the next hold). */
  update(dt: number, feet: Vector3, running: boolean, lift = 0, wall?: WallPlane): void {
    const target = TARGET.set(feet.x, feet.y + CAMERA.pivotHeight + lift, feet.z);
    this.pivot.lerp(target, smoothing(CAMERA.followRate, dt));
    this.place(running ? CAMERA.runDistance : CAMERA.distance, smoothing(CAMERA.armOutRate, dt));
    // Facade balconies and panels stand proud of the wall and are not in the collision boxes.
    if (wall) keepInFront(this.camera.position, wall);
  }

  private place(wanted: number, outBlend: number): void {
    const forward = FORWARD.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = RIGHT.set(-forward.z, 0, forward.x);
    this.ray.set(this.pivot, right);
    const shoulder = Math.max(0, firstHitDistance(this.ray, this.colliders, CAMERA.shoulder + CAMERA.wallPadding)
      - CAMERA.wallPadding);
    const origin = ORIGIN.copy(this.pivot).addScaledVector(right, shoulder);
    const back = BACK.copy(forward).multiplyScalar(-Math.cos(this.pitch)).setY(Math.sin(this.pitch));
    this.ray.set(origin, back);
    const free = firstHitDistance(this.ray, this.colliders, wanted + CAMERA.wallPadding) - CAMERA.wallPadding;
    const allowed = Math.max(CAMERA.minDistance, Math.min(wanted, free));
    // Pull in instantly so walls never cover the player; ease back out.
    this.armLength = allowed < this.armLength ? allowed : this.armLength + (allowed - this.armLength) * outBlend;
    this.camera.position.copy(origin).addScaledVector(back, this.armLength);
    this.camera.rotation.set(-this.pitch, this.yaw + Math.PI, 0, 'YXZ');
  }
}
