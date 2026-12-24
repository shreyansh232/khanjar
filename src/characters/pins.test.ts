import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LimbPins } from './pins';

const DT = 1 / 60;

/** Hips, spine and a left leg with its knee bent straight ahead, as a clip poses it every frame. */
function climber(): { root: Object3D; pose: () => void; at: (name: string) => Vector3 } {
  const root = new Object3D();
  const joints: Array<[name: string, parent: string | null, x: number, y: number, z: number]> = [
    ['pelvis', null, 0, 0.95, 0], ['spine_01', 'pelvis', 0, 0.1, 0], ['spine_02', 'spine_01', 0, 0.12, 0], ['spine_03', 'spine_02', 0, 0.13, 0],
    ['neck_01', 'spine_03', 0, 0.2, 0], ['thigh_l', 'pelvis', 0.1, -0.05, 0], ['calf_l', 'thigh_l', 0, -0.3, 0.3], ['foot_l', 'calf_l', 0, -0.3, -0.3],
  ];
  const bones = new Map(joints.map(([name]) => [name, Object.assign(new Object3D(), { name })]));
  for (const [name, parent] of joints) (parent ? bones.get(parent)! : root).add(bones.get(name)!);
  const pose = (): void => {
    for (const [name, , x, y, z] of joints) {
      bones.get(name)!.position.set(x, y, z);
      bones.get(name)!.quaternion.identity();
    }
    root.updateMatrixWorld(true);
  };
  pose();
  return { root, pose, at: (name) => bones.get(name)!.getWorldPosition(new Vector3()) };
}

describe('LimbPins', () => {
  it('turns his knee out to the wall as the foot takes its hold, not in one frame', () => {
    const { root, pose, at } = climber();
    const pins = new LimbPins(root);
    const [hold, pelvis, chest] = [at('foot_l'), at('pelvis'), at('spine_03')];
    const ahead = at('calf_l');
    let last = ahead;
    pins.targets = { footL: hold, pelvis, chest };
    for (let i = 0; i < 30; i++) {
      pose();
      pins.apply(DT, true);
      root.updateMatrixWorld(true);
      expect(at('calf_l').distanceTo(last), `frame ${i}`).toBeLessThan(0.08);
      expect(at('foot_l').distanceTo(hold)).toBeLessThan(0.02);
      last = at('calf_l');
    }
    expect(last.x - ahead.x).toBeGreaterThan(0.15);
  });
});
