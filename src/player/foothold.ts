// Where a sole stands on a climbable face under a clip's pose: against the stone, on the top of a course that passes
// under it, or flat on the chhajja he stands on.
import { MathUtils, Vector3 } from 'three';
import type { Wall } from '../core/types';
import { SHELF_TOP } from '../world/ledgeRows';
import { facePoint, type LedgeFace, spanAt, uOf } from '../world/ledges';
import { RIG, outAt } from './ledgePose';

export const FOOTHOLD = {
  /** The ankle's distance off the wall with the ball of a braced foot on the stone, m. */
  braced: 0.125,
  /** And beyond the front of a course he stands on, m. */
  onCourse: 0.04,
  /** A course or slab this near his sole, above or below, is stood on, m. */
  stood: 0.15,
  /** One out to this far draws the foot towards it: a foot passing a course is never snatched onto it, m. */
  drawn: 0.35,
  /** On the chhajja he stands no nearer than this to its lip, m. */
  fromLip: 0.08,
} as const;

export function wallOf(face: LedgeFace): Wall {
  const normal = new Vector3(face.normal.x, 0, face.normal.z);
  const origin = facePoint(face, 0, 0, 0);
  return {
    normal,
    face: new Vector3(origin.x, origin.y, origin.z),
    foothold: (ankle, out) => {
      const u = uOf(face, ankle);
      const clipped = outAt(face, ankle);
      let height = ankle.y;
      let off: number = FOOTHOLD.braced;
      for (const row of face.rows) {
        const sole = (row.shelf ? SHELF_TOP : row.y) + RIG.ankle;
        const over = ankle.y - sole;
        if (Math.abs(over) >= FOOTHOLD.drawn || spanAt(row, u) < 0) continue;
        const beyond = Math.max(0, Math.abs(over) - FOOTHOLD.stood) / (FOOTHOLD.drawn - FOOTHOLD.stood);
        height = sole + Math.sign(over) * beyond * FOOTHOLD.drawn;
        const onIt = row.shelf
          ? Math.min(row.out - FOOTHOLD.fromLip, Math.max(FOOTHOLD.braced, clipped))
          : row.out + FOOTHOLD.onCourse;
        // Clear of the course's front for as long as it draws him at all.
        off = MathUtils.lerp(onIt, FOOTHOLD.braced, Math.max(0, 2 * beyond - 1));
      }
      out.copy(ankle).addScaledVector(normal, off - clipped).y = height;
    },
    soles: { L: new Vector3(), R: new Vector3() },
    on: { handL: 0, handR: 0, footL: 0, footR: 0 },
  };
}
