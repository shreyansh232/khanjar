import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SHELF_TOP } from '../world/ledgeRows';
import { LEDGE_FACES, ledgeFaceOf, uOf } from '../world/ledges';
import { leanedShoulder } from './climbPose';
import { RIG, bodyPoint, footTarget, outAt, poseAt, withinReach, wristTarget } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;

describe('hanging pose', () => {
  it('puts every wrist within arm\'s reach of its shoulder on every row of every face', () => {
    for (const f of LEDGE_FACES) {
      f.rows.forEach((_row, i) => {
        const pose = poseAt(i, 0);
        const feet = bodyPoint(f, pose);
        for (const hand of ['L', 'R'] as const) {
          const wrist = wristTarget(f, pose.grips[hand]);
          const reach = wrist.distanceTo(leanedShoulder(f, feet, 0, hand));
          expect(reach, `${f.buildingId} row ${i} ${hand}`).toBeLessThanOrEqual(RIG.armReach);
        }
      });
    }
  });

  it('places the wrist so far under the edge that the knuckles of both hands lie within 4 cm of it', () => {
    // Measured on Arman as he hangs: the clip turns his hands differently.
    const knucklesOverWrist = { left: 0.067, right: 0.096 };
    const row = face.rows[1];
    const wrist = wristTarget(face, poseAt(1, 0).grips.L);
    for (const over of Object.values(knucklesOverWrist)) expect(Math.abs(wrist.y + over - row.y)).toBeLessThan(0.04);
    expect(Math.abs(outAt(face, wrist) - row.out)).toBeLessThan(0.04);
  });

  it('keeps the torso clear of the sunshade: hanging from it, the body is out beyond its lip', () => {
    const feet = bodyPoint(face, poseAt(0, 0));
    expect(outAt(face, feet) - 0.15).toBeGreaterThan(face.rows[0].out);
  });

  it('pulls a far target in to arm\'s length', () => {
    const shoulder = new Vector3();
    expect(withinReach(new Vector3(0, 2, 0), shoulder).length()).toBeCloseTo(RIG.armReach);
    expect(withinReach(new Vector3(0, 0.1, 0), shoulder).length()).toBeCloseTo(0.1);
  });
});

describe('feet', () => {
  it('never reach into the wall or the sunshade slab', () => {
    for (let y = 1.4; y <= 5.4; y += 0.05) {
      // Body out beyond the slab's lip until the soles reach its top, then in on it.
      const feet = new Vector3(face.origin.x + (y < SHELF_TOP ? 0.67 : 0.36), y, -20);
      for (const side of [-1, 1] as const) {
        const target = footTarget(face, feet, uOf(face, feet), side);
        expect(outAt(face, target)).toBeGreaterThanOrEqual(0.1 - 1e-6);
        const insideSlab = target.y > SHELF_TOP - 0.08 && target.y < SHELF_TOP + 0.0 && outAt(face, target) < face.rows[0].out;
        expect(insideSlab).toBe(false);
      }
    }
  });

  it('change smoothly between holds (no popping)', () => {
    let last: Vector3 | null = null;
    for (let y = 1.4; y <= 5.4; y += 0.02) {
      const feet = new Vector3(face.origin.x + (y < 3.4 ? 0.67 : 0.34), y, -20);
      const target = footTarget(face, feet, uOf(face, feet), 1).clone().sub(feet);
      if (last) expect(target.distanceTo(last)).toBeLessThan(0.08);
      last = target;
    }
  });
});
