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

/** A fallen body as the camera will want it: where the head and hips lie and which way the face looks. */
export interface Lying { readonly head: Vector3; readonly hips: Vector3; readonly face: Vector3 }

const SLIDES = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.3, 1.6, 2];
/** Open air wanted over the face, m. */
const OVER_FACE = 0.7;

/**
 * The shortest slide along the ground that leaves a fallen man clear of walls and furniture (cushions and tables are
 * drawn but not solid, so a body can fall into them) with open air over his face. None found: he stays.
 */
export function layClear(collision: CollisionWorld, space: Space, { head, hips, face }: Lying): Vec2 {
  const back = Math.atan2(hips.x - head.x, hips.z - head.z);
  for (const slide of SLIDES) {
    for (let i = 0; i < (slide ? TURNS : 1); i++) {
      const turn = back + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / TURNS);
      const by = new Vector3(Math.sin(turn) * slide, 0, Math.cos(turn) * slide);
      if (liesClear(collision, space, head.clone().add(by), hips.clone().add(by), face)) return [by.x, by.z];
    }
  }
  return [0, 0];
}

function liesClear(collision: CollisionWorld, space: Space, head: Vector3, hips: Vector3, face: Vector3): boolean {
  const lift = new Vector3(0, 0.12, 0);
  const inSolid = [head, hips].some((p) => collision.colliders.some(({ box }) => box.max.y > p.y + LEVEL && box.distanceToPoint(p.clone().add(lift)) < 0.12));
  const sameFloor = Math.abs(collision.groundAt(head.x, head.z, head.y) - collision.groundAt(hips.x, hips.z, hips.y)) < LEVEL;
  if (inSolid || !sameFloor) return false;
  const above = head.clone().addScaledVector(face, OVER_FACE);
  const aside = new Vector3(hips.z - head.z, 0, head.x - hips.x).setLength(0.22);
  return space.clear(head, above) && space.clear(head.clone().add(lift), hips.clone().add(lift))
    && [1, -1].every((side) => space.clear(head.clone().addScaledVector(aside, side).add(lift), above));
}
