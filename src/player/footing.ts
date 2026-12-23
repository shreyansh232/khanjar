// What a pair of feet stands on, for footstep sounds and soft landings; the same answer for the player and everyone else.
import type { Vector3 } from 'three';
import type { Collider, CollisionWorld } from '../core/collision';
import type { Surface } from '../core/events';
import { surfaceUnder } from './climb';

/** Radius of the patch of ground looked at, m. */
const PATCH = 0.3;

/** The collider under someone standing at `feet`; null on the street. */
export function supportUnder(collision: CollisionWorld, feet: Vector3): Collider | null {
  return surfaceUnder(collision.near(feet.x, feet.z, PATCH), feet, PATCH);
}

export function surfaceAt(collision: CollisionWorld, feet: Vector3): Surface {
  const under = supportUnder(collision, feet);
  if (!under) return 'street';
  if (under.tag === 'plank') return 'plank';
  return under.climbable ? 'roof' : 'prop';
}
