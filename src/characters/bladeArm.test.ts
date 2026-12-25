import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BladeArm } from './bladeArm';
import { TALWAR_IN_HAND } from './template';

/** A right arm held out forward (+Z) from the shoulder at 1.4 m, elbow a little bent, the blade standing up from the fist. */
function arm(): { body: Object3D; hand: Object3D; blade: BladeArm; tip: () => Vector3 } {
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
  const body = new Object3D();
  body.add(root);
  body.updateMatrixWorld(true);
  const blade = BladeArm.of({ root, mid, end })!;
  const tip = (): Vector3 => {
    const along = index.getWorldPosition(new Vector3()).sub(pinky.getWorldPosition(new Vector3())).normalize();
    return middle.getWorldPosition(new Vector3()).addScaledVector(along, 0.8);
  };
  return { body, hand: end, blade, tip };
}

describe('BladeArm', () => {
  it('turns a cut by the whole arm, in his own frame: elbow and grip stay as the clip has them', () => {
    for (const facing of [0, 2]) {
      const { body, hand, blade, tip } = arm();
      body.rotation.y = facing;
      body.updateMatrixWorld(true);
      const [elbow, grip] = [hand.parent!.quaternion.clone(), hand.quaternion.clone()];
      const from = body.worldToLocal(tip());
      blade.turn(body, [0.3, 0.2], 1, 1 / 60);
      const to = body.worldToLocal(tip());
      expect(to.x).toBeGreaterThan(from.x + 0.1);
      expect(to.y).toBeLessThan(from.y - 0.05);
      expect(hand.parent!.quaternion.angleTo(elbow)).toBeCloseTo(0, 6);
      expect(hand.quaternion.angleTo(grip)).toBeCloseTo(0, 6);
    }
  });

  it('leaves the arm where the clip has it before the cut turns', () => {
    const { body, blade, tip } = arm();
    const from = tip();
    blade.turn(body, [0.3, 0.2], 0, 1 / 60);
    expect(tip().distanceTo(from)).toBeLessThan(1e-6);
  });

  it('lets go of a cut that is broken off over a few frames, not in one', () => {
    const { body, hand, blade, tip } = arm();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    const from = tip();
    const frame = (weight: number): number => {
      const before = shoulder.quaternion.clone();
      shoulder.quaternion.copy(clip);
      body.updateMatrixWorld(true);
      blade.turn(body, weight ? [-0.35, 0.52] : [0, 0], weight, 1 / 60);
      return shoulder.quaternion.angleTo(before);
    };
    frame(1);
    for (let i = 0; i < 12; i++) expect(frame(0)).toBeLessThan(0.11);
    expect(tip().distanceTo(from)).toBeLessThan(1e-6);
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

  it('swings the arm that carries a drawn sword far less than an empty one', () => {
    const swung = [true, false].map((drawn) => {
      const { body, hand } = arm();
      const sword = new Object3D();
      sword.name = TALWAR_IN_HAND;
      sword.visible = drawn;
      hand.add(sword);
      const shoulder = hand.parent!.parent!;
      const carrying = BladeArm.of({ root: shoulder, mid: hand.parent!, end: hand })!;
      const clip = shoulder.quaternion.clone();
      let furthest = 0;
      for (let i = 0; i < 240; i++) {
        // A walk's swing: a second and a bit to a stride.
        shoulder.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.5 * Math.sin(i / 11)).multiply(clip);
        body.updateMatrixWorld(true);
        carrying.carry(true, 1 / 60);
        if (i > 120) furthest = Math.max(furthest, shoulder.quaternion.angleTo(clip));
      }
      return furthest;
    });
    expect(swung[1]).toBeCloseTo(0.5, 1);
    expect(swung[0]).toBeLessThan(0.3);
  });
});
