// Going round a building's corner while climbing: which face is next and where the hands land on it.
import { type LedgeFace, LEDGE_FACES, facePoint, uOf } from '../world/ledges';
import { clampToRow, intervalAt } from '../world/ledgeRows';

/** How far in from the corner (on the next face) the body lands, m. */
const CORNER_INSET = 0.5;
/** The body must be within this far of the end of its run to wrap, m. */
const AT_END = 0.05;

export interface Landing { face: LedgeFace; u: number }

/**
 * The hold round the convex corner of `face` in `direction` (+1 toward the right when facing the wall) for a
 * body hanging on `row` at `u`; null when the run does not reach the corner or the next face has no hold there.
 */
export function cornerLanding(face: LedgeFace, row: number, u: number, direction: -1 | 1): Landing | null {
  const run = intervalAt(face.rows[row], u);
  if (!run || Math.abs(run[direction > 0 ? 1 : 0] - u) > AT_END) return null;
  const corner = facePoint(face, direction * (face.width / 2), face.rows[row].y, 0);
  if (Math.abs(run[direction > 0 ? 1 : 0] - direction * face.width / 2) > 0.5) return null;
  const nx = face.along.x * direction;
  const nz = face.along.z * direction;
  const next = LEDGE_FACES.find((f) => f.buildingId === face.buildingId && f.normal.x === nx && f.normal.z === nz);
  if (!next || next.rows.length !== face.rows.length) return null;
  const atCorner = uOf(next, corner);
  const landing = clampToRow(next.rows[row], atCorner + (atCorner > 0 ? -CORNER_INSET : CORNER_INSET));
  return landing === null || Math.abs(landing - atCorner) > CORNER_INSET + 0.3 ? null : { face: next, u: landing };
}
