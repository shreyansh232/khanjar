// Puts the cutscene camera where a shot wants it without ever leaving it inside a building, and reads
// back the gameplay camera so a scene can end exactly where play picks up.
import { type PerspectiveCamera, Ray, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import { firstHitDistance } from '../player/camera';
import type { Vec3 } from './keyframes';

/** Kept between the camera and a wall it was pulled in front of, m. */
const WALL_PADDING = 0.3;
const NEAREST = 0.5;
/** Step used to back a camera out of a box toward its subject, m. */
const PUSH_STEP = 0.2;
const MAX_PUSH_STEPS = 60;

const ray = new Ray();
const eye = new Vector3();
const subject = new Vector3();
const toward = new Vector3();

/**
 * Places `camera` at `pos` looking at `look`. With `keepClear` it is pulled in front of anything between it
 * and the subject (like the gameplay spring arm); it is always moved out of any box it ends up inside.
 */
export function placeCamera(
  camera: PerspectiveCamera, colliders: readonly Collider[], pos: Vec3, look: Vec3, fov: number, keepClear = false,
): void {
  eye.set(...pos);
  subject.set(...look);
  if (keepClear) pullInFront(colliders);
  backOutOfBoxes(colliders);
  camera.position.copy(eye);
  camera.lookAt(subject);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

/** Where the gameplay camera is and a point it looks at, for the last key of a hand-over shot. */
export function currentView(camera: PerspectiveCamera, reach = 8): { pos: Vec3; look: Vec3 } {
  const dir = camera.getWorldDirection(new Vector3());
  const p = camera.position;
  return { pos: [p.x, p.y, p.z], look: [p.x + dir.x * reach, p.y + dir.y * reach, p.z + dir.z * reach] };
}

function pullInFront(colliders: readonly Collider[]): void {
  const distance = eye.distanceTo(subject);
  if (distance < 1e-3) return;
  ray.set(subject, toward.subVectors(eye, subject).normalize());
  const free = firstHitDistance(ray, colliders, distance + WALL_PADDING) - WALL_PADDING;
  if (free < distance) eye.copy(subject).addScaledVector(toward, Math.max(NEAREST, free));
}

function backOutOfBoxes(colliders: readonly Collider[]): void {
  toward.subVectors(subject, eye).normalize();
  for (let i = 0; i < MAX_PUSH_STEPS && colliders.some(({ box }) => box.containsPoint(eye)); i++) {
    eye.addScaledVector(toward, PUSH_STEP);
  }
}
