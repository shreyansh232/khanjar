import { describe, expect, it } from 'vitest';
import { MANTLE } from '../characters/motion/climbClips';
import { ledgeFaceOf } from '../world/ledges';
import { frameOf, newMove } from './ledgeMoves';
import { PARAPET_GRIP, ROOF_INSET } from './ledgePath';
import { bodyPoint, outAt, poseAt, RIG, wristTarget } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const pose = poseAt(face.rows.length - 1, 0);
const hands = { L: wristTarget(face, pose.grips.L), R: wristTarget(face, pose.grips.R) };
const HANDS = ['L', 'R'] as const;

function at(t: number) {
  const move = newMove('mantle', pose, 'R', 1, bodyPoint(face, pose), hands);
  move.t = t;
  return frameOf(face, move);
}
const moments = Array.from({ length: 101 }, (_, i) => i / 100);

describe('mantle', () => {
  it('goes from the hang to standing on the roof, never sinking on the way', () => {
    expect(at(0).feet.distanceTo(bodyPoint(face, pose))).toBeLessThan(1e-6);
    expect(at(1).feet.y).toBeCloseTo(face.top);
    expect(outAt(face, at(1).feet)).toBeCloseTo(-ROOF_INSET);
    for (const t of moments.slice(1)) expect(at(t).feet.y).toBeGreaterThanOrEqual(at(t - 0.01).feet.y - 1e-6);
  });

  it('has a hand on the ledge or the parapet until a foot stands on top', () => {
    for (const t of moments) {
      const { share, clipTime } = at(t);
      const held = Math.max(share!.handL!, share!.handR!);
      // The table tells the clip's moments, and the clip runs ahead of the move.
      if (clipTime! / MANTLE.duration < MANTLE.lands.R) expect(held, `at ${t}`).toBeGreaterThan(0.99);
    }
  });

  it('lands both hands on top of the parapet, not in it', () => {
    for (const hand of HANDS) {
      const on = MANTLE.hands[hand][1];
      expect(at(on).wrists[hand].y).toBeGreaterThan(face.top + PARAPET_GRIP.rise);
      expect(at(on).wrists[hand].y).toBeLessThan(face.top + PARAPET_GRIP.rise + 0.07);
    }
  });

  it('keeps the wall under his feet until both have left it, and ends in a stride: one on the roof, one still behind', () => {
    expect(at(0.2).pin).toBe('clip');
    expect(at(0.6).pin).toBe('over');
    const { L, R } = at(1).soles!;
    expect(L!.y).toBeCloseTo(face.top + RIG.ankle, 1);
    expect(R!.y).toBeGreaterThan(face.top + PARAPET_GRIP.rise);
    expect(outAt(face, L!)).toBeLessThan(outAt(face, R!) - 0.4);
    expect(at(1).finished).toBe(true);
  });
});
