// Blocking: finds floor for an actor to stand or kneel on near someone, wherever in the city the scene has to play.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { Space } from './space';
import type { Vec2 } from './types';

const BODY_RADIUS = 0.28;
const BODY_HEIGHT = 1.6;
/** A mark must be on the same floor, give or take a step, m. */
const LEVEL = 0.25;
const CHEST = 0.7;
const TURNS = 16;

/**
 * A free spot `distance` from `at`, as near as can be to direction `toward` (a ground vector), on the same floor
 * and with nothing standing between. Falls back to the preferred spot when the place is that cramped.
 */
export function markNear(collision: CollisionWorld, space: Space, at: Vector3, toward: Vec2, distance: number): Vec2 {
  const preferred = Math.atan2(toward[0], toward[1]);
  const spot = (turn: number): Vec2 => [at.x + Math.sin(turn) * distance, at.z + Math.cos(turn) * distance];
  for (let i = 0; i < TURNS; i++) {
    // Preferred direction first, then alternately to either side of it.
    const turn = preferred + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / TURNS);
    if (isFree(collision, space, at, spot(turn))) return spot(turn);
  }
  return spot(preferred);
}

function isFree(collision: CollisionWorld, space: Space, at: Vector3, [x, z]: Vec2): boolean {
  const floor = collision.groundAt(x, z, at.y);
  if (Math.abs(floor - collision.groundAt(at.x, at.z, at.y)) > LEVEL) return false;
  const blocked = collision.colliders.some(({ box }) =>
    x + BODY_RADIUS > box.min.x && x - BODY_RADIUS < box.max.x && z + BODY_RADIUS > box.min.z && z - BODY_RADIUS < box.max.z
    && box.max.y > floor + LEVEL && box.min.y < floor + BODY_HEIGHT);
  return !blocked && space.clear(new Vector3(at.x, floor + CHEST, at.z), new Vector3(x, floor + CHEST, z));
}

/** How far a fallen body must slide along the ground so that neither end of it lies inside a wall. */
export function clearOfWalls(collision: CollisionWorld, head: Vector3, hips: Vector3): Vec2 {
  const back = new Vector3().subVectors(hips, head).setY(0).normalize();
  const buried = (p: Vector3, slide: number): boolean => collision.colliders.some(({ box }) =>
    box.max.y > p.y + 0.3 && box.distanceToPoint(PROBE.copy(p).addScaledVector(back, slide).setY(p.y + 0.2)) < 0.12);
  for (let slide = 0; slide < 2; slide += 0.1) if (!buried(head, slide) && !buried(hips, slide)) return [back.x * slide, back.z * slide];
  return [0, 0];
}

const PROBE = new Vector3();
