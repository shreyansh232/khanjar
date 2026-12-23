import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LimbPins } from './pins';

/** Two arms hanging from shoulders at 1.4 m, each with a hand whose knuckles are `knuckle` m past the wrist. */
function body(knuckle: number): Object3D {
  const root = new Object3D();
  for (const [side, x] of [['l', 0.18], ['r', -0.18]] as const) {
    const [upper, lower, hand, middle] = ['upperarm', 'lowerarm', 'hand', 'middle_01'].map((name) => {
      const bone = new Object3D();
      bone.name = `${name}_${side}`;
      return bone;
    });
    upper.position.set(x, 1.4, 0);
    lower.position.y = -0.26;
    hand.position.y = -0.26;
    middle.position.y = -knuckle;
    root.add(upper.add(lower.add(hand.add(middle))));
  }
  return root;
}

describe('LimbPins', () => {
  it.each([0.08, 0.11, 0.14])('lays the knuckles of a hand %s m long on the edge it holds', (length) => {
    const root = body(length);
    const pins = new LimbPins(root);
    const edge = 1.75;
    pins.targets = { handL: new Vector3(0.2, edge - 0.05, 0.2), handR: new Vector3(-0.2, edge - 0.05, 0.2), knuckles: 0.05 };
    for (let i = 0; i < 90; i++) {
      root.updateMatrixWorld(true);
      pins.apply(1 / 60, true);
    }
    root.updateMatrixWorld(true);
    for (const name of ['middle_01_l', 'middle_01_r']) {
      expect(root.getObjectByName(name)!.getWorldPosition(new Vector3()).y).toBeCloseTo(edge, 2);
    }
  });
});
