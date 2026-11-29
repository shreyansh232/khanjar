import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solveTwoBone } from './ik';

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
});
