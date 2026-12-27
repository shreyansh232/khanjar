import { BoxGeometry, Mesh, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Dropped } from './dropped';
import type { GroundAt } from './motion/feet';
import { jointsOf, LimpBody, type SolidAt } from './motion/limp';

const DT = 1 / 60;
const FLAT = (): number => 0;
const OPEN: SolidAt = () => false;

/** A standing man of bare joints, facing +Z: each bone at its height, sideways place and parent. */
function man(): Object3D {
  const root = new Object3D();
  const joint = (name: string, parent: Object3D, x: number, y: number, z = 0): Object3D => {
    const bone = new Object3D();
    bone.name = name;
    parent.attach(bone);
    bone.position.copy(parent.worldToLocal(new Vector3(x, y, z)));
    bone.updateWorldMatrix(true, false);
    return bone;
  };
  const pelvis = joint('pelvis', root, 0, 0.95);
  const chest = joint('spine_03', joint('spine_02', joint('spine_01', pelvis, 0, 1.05), 0, 1.15), 0, 1.28);
  joint('Head', joint('neck_01', chest, 0, 1.5), 0, 1.6);
  for (const [side, x] of [['l', 1], ['r', -1]] as const) {
    const shoulder = joint(`upperarm_${side}`, joint(`clavicle_${side}`, chest, 0.05 * x, 1.45), 0.18 * x, 1.45);
    joint(`hand_${side}`, joint(`lowerarm_${side}`, shoulder, 0.22 * x, 1.18), 0.24 * x, 0.95, 0.06);
    joint(`foot_${side}`, joint(`calf_${side}`, joint(`thigh_${side}`, pelvis, 0.1 * x, 0.9), 0.1 * x, 0.5, 0.03), 0.1 * x, 0.09);
  }
  root.updateMatrixWorld(true);
  return root;
}

function fall(root: Object3D, push: { x: number; z: number; force: number }, ground: GroundAt = FLAT, solid = OPEN): { settled: boolean; joints: Map<string, Vector3> } {
  const body = new LimpBody(root, jointsOf(root), DT, push, ground, solid);
  for (let t = 0; t < 5 && !body.settled; t += DT) body.update(DT);
  root.updateMatrixWorld(true);
  return { settled: body.settled, joints: jointsOf(root) };
}

describe('LimpBody', () => {
  it('held by the shoulders follows the hands, the rest of him dragging after, and drops when let go', () => {
    const root = man();
    const body = new LimpBody(root, jointsOf(root), DT, { x: 0, z: -1, force: 1 }, FLAT, OPEN);
    for (let t = 0; t < 8; t += DT) body.update(DT);
    const lay = body.hips.clone();
    const hands = body.shoulders.clone().setY(0.45);
    body.hold(hands);
    for (let t = 0; t < 4; t += DT) {
      hands.z += 0.7 * DT;
      body.update(DT);
    }
    expect(body.settled).toBe(false);
    expect(body.shoulders.distanceTo(hands)).toBeLessThan(0.05);
    // Turned about by the pull, he has come nearly the whole way, hips behind.
    expect(body.hips.z - lay.z).toBeGreaterThan(1.5);
    expect(body.hips.z).toBeLessThan(hands.z - 0.3);
    expect(body.hips.y).toBeLessThan(0.4);
    body.hold(null);
    for (let t = 0; t < 8; t += DT) body.update(DT);
    expect(body.shoulders.y).toBeLessThan(0.3);
    expect(body.settled).toBe(true);
  });
  it('falls the way he was struck, lies flat and comes to rest', () => {
    for (const [x, z] of [[0, -1], [0, 1], [1, 0]]) {
      const { settled, joints } = fall(man(), { x, z, force: 1.5 });
      const chest = joints.get('spine_03')!;
      expect(settled).toBe(true);
      expect(chest.x * x + chest.z * z).toBeGreaterThan(0.3);
      for (const [name, at] of joints) expect(at.y, name).toBeLessThan(0.5);
    }
  });

  it('gives at the knees at once: his hips are near the ground within half a second', () => {
    const root = man();
    const body = new LimpBody(root, jointsOf(root), DT, { x: 0, z: -1, force: 1 }, FLAT, OPEN);
    for (let t = 0; t < 0.5; t += DT) body.update(DT);
    root.updateMatrixWorld(true);
    expect(jointsOf(root).get('pelvis')!.y).toBeLessThan(0.45);
  });

  it('never sinks into the ground, and keeps his limbs their length', () => {
    const { joints } = fall(man(), { x: 0, z: -1, force: 2.2 });
    for (const [name, at] of joints) expect(at.y, name).toBeGreaterThan(-0.02);
    expect(joints.get('thigh_l')!.distanceTo(joints.get('calf_l')!)).toBeCloseTo(0.401, 2);
    expect(joints.get('lowerarm_r')!.distanceTo(joints.get('hand_r')!)).toBeCloseTo(0.239, 2);
  });

  it('drapes over a step instead of hanging in the air beside it', () => {
    const steps = (_x: number, z: number): number => (z < -0.4 ? 0 : 0.4);
    const root = man();
    root.position.y = 0.4;
    root.updateMatrixWorld(true);
    const { joints } = fall(root, { x: 0, z: -1, force: 1.5 }, steps);
    expect(joints.get('Head')!.z).toBeLessThan(-0.4);
    expect(joints.get('Head')!.y).toBeLessThan(0.35);
  });

  it('is stopped by a wall behind him', () => {
    const { joints } = fall(man(), { x: 0, z: -1, force: 2.2 }, FLAT, (_x, _y, z) => z < -0.35);
    for (const [name, at] of joints) expect(at.z, name).toBeGreaterThan(-0.45);
  });

  it.each<[string, SolidAt]>([
    ['where everything about him is solid', () => true],
    ['in a passage as wide as his shoulders', (x) => Math.abs(x) > 0.4],
    ['in a corner', (x, _y, z) => x > 0.35 || z < -0.3],
  ])('does not stay on his feet %s', (_where, solid) => {
    for (const [x, z] of [[0, -1], [1, 0], [0.7, -0.7]]) {
      const { joints } = fall(man(), { x, z, force: 1.5 }, FLAT, solid);
      expect(joints.get('Head')!.y, `struck toward ${x}, ${z}`).toBeLessThan(0.6);
    }
  });
});

describe('Dropped', () => {
  it('falls out of the hand, lies flat on the ground and goes back when he is up again', () => {
    const hand = new Object3D();
    hand.position.set(0.3, 1, 0);
    const sword = new Object3D();
    const blade = new Mesh(new BoxGeometry(0.03, 0.8, 0.01));
    blade.position.y = 0.4;
    sword.add(blade);
    hand.add(sword);
    hand.updateMatrixWorld(true);
    const dropped = new Dropped(sword, new Vector3(0.5, 0, 0), FLAT);
    for (let t = 0; t < 3; t += DT) dropped.update(DT);
    hand.updateMatrixWorld(true);
    const [grip, tip] = [sword.localToWorld(new Vector3()), sword.localToWorld(new Vector3(0, 0.8, 0))];
    expect(grip.y).toBeCloseTo(0.015, 1);
    expect(tip.y).toBeCloseTo(0.015, 1);
    expect(grip.distanceTo(tip)).toBeCloseTo(0.8, 2);
    dropped.restore();
    expect(sword.position.length()).toBe(0);
  });
});
