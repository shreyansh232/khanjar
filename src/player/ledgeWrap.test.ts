import { describe, expect, it } from 'vitest';
import { bodyIntervals } from '../world/ledgeRows';
import { LEDGE_FACES, ledgeFaceOf } from '../world/ledges';
import { cornerLanding } from './ledgeWrap';

describe('cornerLanding', () => {
  const face = ledgeFaceOf('b13', { x: 1, z: 0 })!;
  const end = Math.max(...bodyIntervals(face.rows[1]).map((i) => i[1]));

  it('finds the next wall round a convex corner, facing the way he was travelling', () => {
    const next = cornerLanding(face, 1, end, 1);
    expect(next).not.toBeNull();
    expect(next!.face.buildingId).toBe(face.buildingId);
    expect(next!.face.normal).toEqual({ x: face.along.x, z: face.along.z });
  });

  it('needs the climber at the end of the run, and a ledge on the next wall', () => {
    expect(cornerLanding(face, 1, end - 1, 1)).toBeNull();
    expect(cornerLanding(face, 1, end, -1)).toBeNull();
  });

  it('only wraps onto faces of the same building', () => {
    for (const f of LEDGE_FACES) {
      for (const d of [-1, 1] as const) {
        const iv = bodyIntervals(f.rows[1]);
        if (!iv.length) continue;
        const e = d > 0 ? Math.max(...iv.map((i) => i[1])) : Math.min(...iv.map((i) => i[0]));
        const next = cornerLanding(f, 1, e, d);
        if (next) expect(next.face.buildingId).toBe(f.buildingId);
      }
    }
  });
});
