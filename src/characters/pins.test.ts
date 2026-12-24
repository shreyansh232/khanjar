import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Wall } from '../core/types';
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

  /** A wall facing back at him, `z` m in front: a sole stands 0.1 off it. */
  const stone = (z: number): Wall => ({
    normal: new Vector3(0, 0, -1),
    face: new Vector3(0, 0, z),
    foothold: (ankle, out) => out.copy(ankle).setZ(z - 0.1),
    soles: { L: new Vector3(), R: new Vector3() },
    on: { handL: 0, handR: 0, footL: 0, footR: 0 },
  });

  it('holds a planted sole to the millimetre while the body moves over it', () => {
    const { root, pose, at } = climber();
    const pins = new LimbPins(root);
    pins.targets = { share: { footL: 1 }, wall: stone(0.4) };
    const hold = new Vector3();
    for (let i = 0; i < 40; i++) {
      root.position.set(0, Math.max(0, i - 20) * 0.005, 0);
      pose();
      pins.apply(DT, true);
      if (i === 20) hold.copy(at('foot_l'));
      if (i > 20) expect(at('foot_l').distanceTo(hold), `frame ${i}`).toBeLessThan(0.001);
    }
    expect(pins.targets.wall!.soles.L.distanceTo(hold)).toBeLessThan(0.001);
    expect(hold.z).toBeCloseTo(0.3, 2);
  });

  it('lets a sole come off its hold once the leg is straight, rather than drag it or stretch to it', () => {
    const { root, pose, at } = climber();
    const pins = new LimbPins(root);
    pins.targets = { share: { footL: 1 }, wall: stone(0.4) };
    for (let i = 0; i < 90; i++) {
      root.position.set(0, Math.max(0, i - 20) * 0.01, 0);
      pose();
      pins.apply(DT, true);
    }
    expect(pins.targets.wall!.on.footL).toBe(0);
    // Back where the clip has it, under the hip.
    expect(at('foot_l').y).toBeGreaterThan(0.6);
  });

  it('keeps the clip\'s bend of the knee, and swings it aside only out of the stone', () => {
    const knee = (z: number): Vector3 => {
      const { root, pose, at } = climber();
      const pins = new LimbPins(root);
      pins.targets = { share: { footL: 1 }, wall: stone(z) };
      for (let i = 0; i < 30; i++) {
        pose();
        pins.apply(DT, true);
      }
      return at('calf_l');
    };
    const clear = knee(0.6);
    expect(Math.abs(clear.x - 0.1)).toBeLessThan(0.08);
    const near = knee(0.3);
    expect(0.3 - near.z).toBeGreaterThan(0.05);
    expect(near.x).toBeGreaterThan(0.15);
  });
});
