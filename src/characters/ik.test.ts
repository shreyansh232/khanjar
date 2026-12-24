import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solveTwoBone, stretch } from './ik';

/** A straight arm along +X: shoulder at origin, elbow at 0.3, hand at 0.55. */
function arm(): { root: Object3D; mid: Object3D; end: Object3D; scene: Object3D } {
  const scene = new Object3D();
  const root = new Object3D();
  const mid = new Object3D();
  const end = new Object3D();
  mid.position.set(0.3, 0, 0);
  end.position.set(0.25, 0, 0);
  scene.add(root);
  root.add(mid);
  mid.add(end);
  scene.updateMatrixWorld(true);
  return { root, mid, end, scene };
}

describe('solveTwoBone', () => {
  it('puts the hand on a reachable target', () => {
    const limb = arm();
    const target = new Vector3(0.2, 0.35, 0.1);
    solveTwoBone(limb, target, new Vector3(0, -1, 0));
    expect(limb.end.getWorldPosition(new Vector3()).distanceTo(target)).toBeLessThan(1e-3);
  });

  it('bends the elbow toward the pole', () => {
    const limb = arm();
    solveTwoBone(limb, new Vector3(0.3, 0, 0), new Vector3(0.15, -1, 0));
    expect(limb.mid.getWorldPosition(new Vector3()).y).toBeLessThan(-0.05);
  });

  it('reaches straight toward a target that is too far', () => {
    const limb = arm();
    solveTwoBone(limb, new Vector3(0, 2, 0), new Vector3(1, 0, 0));
    const hand = limb.end.getWorldPosition(new Vector3());
    expect(hand.x).toBeCloseTo(0, 2);
    expect(hand.y).toBeCloseTo(0.55, 2);
  });

  it('straightens and bends again without a jerk while the target runs out of reach and back', () => {
    const limb = arm();
    const elbow = new Vector3();
    const heights: number[] = [];
    // A quarter of a second each way, at walking speed.
    for (let i = -15; i <= 15; i++) {
      solveTwoBone(limb, new Vector3(0.9 - Math.abs(i) * 0.025, 0, 0), new Vector3(0.2, -1, 0));
      heights.push(limb.mid.getWorldPosition(elbow).y);
    }
    const jumps = heights.slice(1).map((y, i) => Math.abs(y - heights[i]));
    expect(Math.max(...jumps)).toBeLessThan(0.06);
  });
});

describe('stretch', () => {
  it('is exact until a limb is all but straight, and never quite its whole length', () => {
    expect(stretch(1, 0.98)).toBe(0.98);
    expect(stretch(1, 0.99)).toBeCloseTo(0.988, 3);
    expect(stretch(1, 1)).toBeGreaterThan(0.99);
    expect(stretch(1, 5)).toBeLessThanOrEqual(1);
  });
});
