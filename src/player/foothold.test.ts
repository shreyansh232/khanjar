import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SHELF_TOP } from '../world/ledgeRows';
import { facePoint, ledgeFaceOf } from '../world/ledges';
import { FOOTHOLD, wallOf } from './foothold';
import { outAt, RIG } from './ledgePose';

const face = ledgeFaceOf('fw-s1', { x: 0, z: -1 })!;
const wall = wallOf(face);
const stand = (y: number, out: number): Vector3 => {
  const ankle = facePoint(face, 0, y, out);
  const at = new Vector3();
  wall.foothold(new Vector3(ankle.x, ankle.y, ankle.z), at);
  return at;
};

describe('where a sole stands on a captured climb', () => {
  it('is against plain stone, at the height the clip has it', () => {
    const at = stand(face.rows[3].y - 0.6, 0.3);
    expect(at.y).toBeCloseTo(face.rows[3].y - 0.6);
    expect(outAt(face, at)).toBeCloseTo(FOOTHOLD.braced);
  });

  it('is on top of a course that passes under it', () => {
    const at = stand(face.rows[3].y + RIG.ankle + 0.15, 0.1);
    expect(at.y).toBeCloseTo(face.rows[3].y + RIG.ankle);
    expect(outAt(face, at)).toBeCloseTo(face.rows[3].out + FOOTHOLD.onCourse);
  });

  it('is flat on the chhajja he stands on, short of its lip', () => {
    const at = stand(SHELF_TOP + 0.2, 0.6);
    expect(at.y).toBeCloseTo(SHELF_TOP + RIG.ankle);
    expect(outAt(face, at)).toBeCloseTo(face.rows[0].out - FOOTHOLD.fromLip);
  });
});
