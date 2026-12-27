// Two men face to face, as a moment of play shows them: the view from beside the two with both in the picture, and the
// hand one holds out to stop the other. Used at both gates.
import { Vector3 } from 'three';
import type { P2 } from '../ai/geometry';
import type { CollisionWorld } from '../core/collision';
import type { Shot } from '../core/types';

/** How far off the middle of the two the lens stands, and the heights of the lens and of what it looks at, m. */
export interface Framing { readonly distance: number; readonly eye: number; readonly at: number }
/** Both from the thighs up; and nearer, for the two faces. */
export const WIDE: Framing = { distance: 1.55, eye: 1.45, at: 1.34 };
export const NEAR: Framing = { distance: 1.15, eye: 1.55, at: 1.47 };

/**
 * The view stands on the first man's left if it can, `rounds` rad toward his front (− toward his back), so that both
 * faces show, and somewhat `nearer` where there is no room.
 */
const PLACES = { rounds: [0.25, 0.6, -0.2, 0.95], nearer: [1, 0.8] } as const;
/** The lens keeps this far short of a wall, m. */
const ROOM = 0.35;

/** The view of `me` and a man at `them`, or null when nothing solid leaves room for one. */
export function twoShot(collision: CollisionWorld, me: Vector3, them: P2, framing: Framing = WIDE): Shot | null {
  const toward = new Vector3(them.x - me.x, 0, them.z - me.z).normalize();
  const side = new Vector3(toward.z, 0, -toward.x);
  const middle = new Vector3((me.x + them.x) / 2, me.y + framing.at, (me.z + them.z) / 2);
  const faces = [new Vector3(me.x, me.y + 1.55, me.z), new Vector3(them.x, me.y + 1.6, them.z)];
  for (const near of PLACES.nearer) {
    for (const free of [1, -1]) {
      for (const round of PLACES.rounds) {
        const out = side.clone().multiplyScalar(free * Math.cos(round)).addScaledVector(toward, Math.sin(round));
        const eye = middle.clone().addScaledVector(out, framing.distance * near).setY(me.y + framing.eye);
        const beyond = eye.clone().addScaledVector(out, ROOM);
        if (collision.lineOfSight(middle, beyond) && faces.every((face) => collision.lineOfSight(eye, face))) return { eye, at: middle };
      }
    }
  }
  return null;
}

/** Where the free hand of a man at `from` is when it says stop to one at `to`, into `out`. */
export function haltHand(from: Vector3, to: Vector3, out: Vector3): Vector3 {
  const away = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  const [x, z] = [(to.x - from.x) / away, (to.z - from.z) / away];
  return out.set(from.x + x * 0.5 + z * 0.14, from.y + 1.34, from.z + z * 0.5 - x * 0.14);
}
