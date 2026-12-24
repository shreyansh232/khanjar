// Where a sole stands on a climbable face on a captured climb: against the stone, on the top of a course that passes
// under it, or flat on the chhajja he stands on.
import { Vector3 } from 'three';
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
  catches: 0.25,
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
        if (Math.abs(ankle.y - sole) > FOOTHOLD.catches || spanAt(row, u) < 0) continue;
        height = sole;
        off = row.shelf
          ? Math.min(row.out - FOOTHOLD.fromLip, Math.max(FOOTHOLD.braced, clipped))
          : row.out + FOOTHOLD.onCourse;
      }
      out.copy(ankle).addScaledVector(normal, off - clipped).y = height;
    },
    soles: { L: new Vector3(), R: new Vector3() },
  };
}
