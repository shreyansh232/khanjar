// How Arman takes the man he has caught: down with him, and on one knee at his side while he gives up the letter.
import { Vector3 } from 'three';
import { headingTo } from '../ai/geometry';
import type { CollisionWorld } from '../core/collision';
import type { PlayerAction } from '../core/types';

/** He is at the man's side in this long, s, and kneels this far from him, m: side by side, so the catch can be seen. */
const DIVE_SECONDS = 0.35;
const BESIDE = 0.8;

interface Catch {
  /** Where Arman was, where the caught man lies and the way he was running. */
  from: Vector3;
  man: Vector3;
  heading: number;
  /** How long Arman stays down with him, s. */
  seconds: number;
}

export function bearDown({ from, man, heading, seconds }: Catch, collision: CollisionWorld): PlayerAction {
  const start = from.clone();
  const to = atHisSide(man, heading, collision);
  const face = headingTo(to, man);
  const position = new Vector3();
  let time = 0;
  return {
    update: (dt) => {
      time += dt;
      position.lerpVectors(start, to, Math.min(1, time / DIVE_SECONDS));
      return { position, face, anim: time < 0.6 ? 'land' : 'kneel', done: time >= seconds };
    },
  };
}

/** At whichever side of him has floor, or behind him where the way is narrow. */
function atHisSide({ x, y, z }: Vector3, heading: number, collision: CollisionWorld): Vector3 {
  const side = [1, -1]
    .map((sign) => new Vector3(x + Math.cos(heading) * BESIDE * sign, y, z - Math.sin(heading) * BESIDE * sign))
    .find((at) => Math.abs(collision.groundAt(at.x, at.z, y + 0.5, 0.2) - y) < 0.15);
  return side ?? new Vector3(x - Math.sin(heading) * BESIDE, y, z - Math.cos(heading) * BESIDE);
}
