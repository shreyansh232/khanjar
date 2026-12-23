import { Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BladeArm } from './bladeArm';
import { TALWAR_IN_HAND } from './template';

/** A right arm held out forward (+Z) from the shoulder at 1.4 m, elbow a little bent, the blade standing up from the fist. */
function arm(): { hand: Object3D; blade: BladeArm; nearest: (p: Vector3) => number } {
  const [root, mid, end, middle, index, pinky] = ['upperarm_r', 'lowerarm_r', 'hand_r', 'middle_01_r', 'index_01_r', 'pinky_01_r'].map((name) => {
    const bone = new Object3D();
    bone.name = name;
    return bone;
  });
  root.position.y = 1.4;
  root.rotation.x = -Math.PI / 2 - 0.4;
  mid.position.y = -0.26;
  mid.rotation.x = 0.8;
  end.position.y = -0.26;
  end.rotation.x = Math.PI / 2 - 0.4;
  middle.position.z = 0.1;
  index.position.set(0, 0.03, 0.1);
  pinky.position.set(0, -0.03, 0.1);
  root.add(mid.add(end.add(middle, index, pinky)));
  root.updateMatrixWorld(true);
  const blade = BladeArm.of({ root, mid, end })!;
  const nearest = (p: Vector3): number => {
    const grip = end.getWorldPosition(new Vector3()).lerp(middle.getWorldPosition(new Vector3()), 0.6);
    const along = index.getWorldPosition(new Vector3()).sub(pinky.getWorldPosition(new Vector3())).normalize();
    const reach = Math.min(0.83, Math.max(0.05, p.clone().sub(grip).dot(along)));
    return grip.addScaledVector(along, reach).distanceTo(p);
  };
  return { hand: end, blade, nearest };
}

describe('BladeArm', () => {
  it('brings the blade onto the body it is meant for, and keeps the line of the cut', () => {
    const { hand, blade, nearest } = arm();
    const mark = new Vector3(0.3, 1.45, 0.45);
    const before = hand.getWorldQuaternion(new Quaternion());
    expect(nearest(mark)).toBeGreaterThan(0.25);
    blade.carry(mark, 1);
    expect(nearest(mark)).toBeCloseTo(0.14, 2);
    expect(hand.getWorldQuaternion(new Quaternion()).angleTo(before)).toBeCloseTo(0, 3);
  });

  it('leaves a blade that already touches him, and one that is not drawn yet, where the clip has them', () => {
    const { hand, blade } = arm();
    const at = hand.getWorldPosition(new Vector3());
    blade.carry(at.clone().add(new Vector3(0, 0.4, 0.1)), 1);
    blade.carry(new Vector3(0.3, 1.45, 0.45), 0);
    expect(hand.getWorldPosition(new Vector3()).distanceTo(at)).toBeLessThan(1e-3);
  });

  it('turns a drawn sword that hangs across his legs until it points ahead, and leaves an empty hand alone', () => {
    for (const drawn of [true, false]) {
      const body = new Object3D();
      const hand = new Object3D();
      hand.name = 'hand_r';
      hand.position.set(-0.25, 0.8, 0);
      const sword = new Object3D();
      sword.name = TALWAR_IN_HAND;
      sword.visible = drawn;
      const [middle, index, pinky] = ['middle_01_r', 'index_01_r', 'pinky_01_r'].map((name) => {
        const bone = new Object3D();
        bone.name = name;
        return bone;
      });
      middle.position.y = -0.1;
      // The clip's fist points the blade ahead and to his left, across his thighs.
      const across = new Vector3(0.6, -0.2, 0.6).normalize();
      index.position.copy(across).multiplyScalar(0.03);
      pinky.position.copy(across).multiplyScalar(-0.03);
      body.add(hand.add(middle, index, pinky, sword));
      const blade = BladeArm.of({ root: hand, mid: hand, end: hand })!;
      for (let i = 0; i < 90; i++) {
        hand.quaternion.identity();
        body.updateMatrixWorld(true);
        blade.bear(body, true, 1 / 60);
      }
      body.updateMatrixWorld(true);
      const way = index.getWorldPosition(new Vector3()).sub(pinky.getWorldPosition(new Vector3())).normalize();
      if (drawn) expect(way.x).toBeLessThan(0);
      else expect(way.x).toBeCloseTo(across.x, 5);
      expect(way.y).toBeCloseTo(across.y, 5);
    }
  });
});
