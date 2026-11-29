import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyOutOf } from '../world/ledgeRows';
import { ledgeFaceOf } from '../world/ledges';
import { bodyPath, crossesShelf, mantlePath } from './ledgePath';
import { mantleLimbs } from './ledgeClimb';
import { bodyPoint, outAt, poseAt } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;

describe('bodyPath', () => {
  it('pulling up onto the sunshade goes out round its lip, never through the slab', () => {
    const from = bodyPoint(face, poseAt(0, 0));
    const to = bodyPoint(face, poseAt(1, 0));
    expect(crossesShelf(face, from.y, to.y)).toBe(true);
    const lip = face.rows[0].out + 0.15;
    for (let t = 0; t <= 1; t += 0.01) {
      const p = bodyPath(face, from, to, t, true);
      const nearSlab = p.y > face.rows[0].y - 0.1 && p.y < face.rows[0].y + 1.75;
      if (nearSlab && p.y < to.y - 0.02) expect(outAt(face, p)).toBeGreaterThanOrEqual(lip);
    }
    expect(bodyPath(face, from, to, 1, true).distanceTo(to)).toBeLessThan(1e-6);
  });

  it('lowering back down mirrors it', () => {
    const from = bodyPoint(face, poseAt(1, 0));
    const to = bodyPoint(face, poseAt(0, 0));
    expect(crossesShelf(face, from.y, to.y)).toBe(true);
    expect(outAt(face, bodyPath(face, from, to, 0.3, true))).toBeGreaterThanOrEqual(bodyOutOf(face.rows[0]) - 1e-6);
  });

  it('moves between upper rows are plain smooth lines', () => {
    const a = bodyPoint(face, poseAt(2, 0));
    const b = bodyPoint(face, poseAt(3, 0));
    expect(crossesShelf(face, a.y, b.y)).toBe(false);
    expect(bodyPath(face, a, b, 0.5, false).y).toBeCloseTo((a.y + b.y) / 2);
  });
});

describe('mantlePath', () => {
  it('clears the parapet and merlons (7.32 m) while crossing the wall plane, then lands on the roof', () => {
    for (let t = 0; t <= 1; t += 0.01) {
      const p = mantlePath(face, 0, t);
      const out = outAt(face, p);
      if (out > -0.35 && out < 0.15) expect(p.y).toBeGreaterThan(face.top + 0.32);
    }
    const end: Vector3 = mantlePath(face, 0, 1);
    expect(end.y).toBeCloseTo(face.top);
    expect(outAt(face, end)).toBeLessThan(-0.5);
  });
});

describe('mantleLimbs', () => {
  const targets = { handL: new Vector3(), handR: new Vector3(), footL: new Vector3(), footR: new Vector3() };
  it('frees the feet once over the parapet, then the hands', () => {
    expect(mantleLimbs(targets, 0.2)).toBe(targets);
    expect(Object.keys(mantleLimbs(targets, 0.6)!)).toEqual(['handL', 'handR']);
    expect(mantleLimbs(targets, 0.9)).toBeNull();
  });
});
