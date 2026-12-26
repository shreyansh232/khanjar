// Where two blades meet: as near what was struck at as both men can put steel.
import { Vector3 } from 'three';
import type { Span } from '../core/types';

/** Two blades meet this far out from what was struck at, toward the man who struck, m, where both reach there. */
const OUT = 0.4;
/** The point is kept this far inside what each reaches: both men still move before they are seen, m. */
const MARGIN = 0.1;
/** Rounds of bringing the point into one man's reach and then the other's. */
const ROUNDS = 8;

const AWAY = new Vector3();

/**
 * Where the blades meet on the way to `struck` from a man at `from`, within both of `spans` where they have room in
 * common. A man with no blade out puts no bounds on it.
 */
export function bladeMeeting(struck: Vector3, from: Vector3, spans: ReadonlyArray<Span | null>): Vector3 {
  const point = from.clone().sub(struck).setY(0).setLength(OUT).add(struck);
  for (let round = 0; round < ROUNDS; round++) {
    for (const span of spans) if (span) bringWithin(point, span);
  }
  return point;
}

function bringWithin(point: Vector3, { shoulder, near, far }: Span): void {
  // A blade that reaches in a narrow band has the point at its far end: a blow drives the shoulder on into it.
  const inside = Math.min(MARGIN, far - near);
  const outside = Math.min(MARGIN, far - near - inside);
  AWAY.copy(point).sub(shoulder);
  const away = AWAY.length();
  const held = Math.min(far - outside, Math.max(near + inside, away));
  if (held !== away) point.copy(shoulder).addScaledVector(AWAY.normalize(), held);
}
