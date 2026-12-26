import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Landing } from '../../core/types';
import { boneIndex, Pose } from './pose';
import { Reel, REEL, reelAt } from './reel';

const DT = 1 / 60;
const LEFT = new Vector3(1, 0, 0);
const BACK = new Vector3(0, 0, -1);
const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'];

/** A man struck once, `seconds` ago. */
function struck(push: Vector3, on: Landing, force = 1, seconds = REEL.peak): Pose {
  const reel = new Reel(new Quaternion(), 1);
  reel.strike(push, force, on);
  reel.update(seconds);
  const pose = new Pose();
  reel.apply(pose);
  return pose;
}

/** Which way the top of `bone` points in a man who stood straight, and which way it faces. */
function carried(pose: Pose, bone: string): { up: Vector3; ahead: Vector3 } {
  const turn = new Quaternion();
  for (const name of TRUNK.slice(0, TRUNK.indexOf(bone) + 1)) turn.multiply(new Quaternion().fromArray(pose.rotations, boneIndex(name) * 4));
  return { up: new Vector3(0, 1, 0).applyQuaternion(turn), ahead: new Vector3(0, 0, 1).applyQuaternion(turn) };
}

const turnOf = (pose: Pose, bone: string): number => new Quaternion().fromArray(pose.rotations, boneIndex(bone) * 4).angleTo(new Quaternion());

describe('reelAt', () => {
  it('shows a part of the blow on the frame of contact, all of it soon after, and none in the end', () => {
    expect(reelAt(0)).toBe(REEL.jolt);
    expect(reelAt(REEL.peak)).toBe(1);
    expect(reelAt(REEL.held)).toBeCloseTo(1);
    expect(reelAt(REEL.over)).toBeCloseTo(0);
  });
});

describe('Reel', () => {
  it('throws him the way the blow drives him: over and round to that side, and back', () => {
    const left = carried(struck(LEFT, 'mid'), 'spine_03');
    expect(left.up.x).toBeGreaterThan(0.25);
    expect(left.ahead.x).toBeGreaterThan(0.25);
    const right = carried(struck(LEFT.clone().negate(), 'mid'), 'spine_03');
    expect(right.up.x).toBeCloseTo(-left.up.x, 1);
    expect(carried(struck(BACK, 'mid'), 'spine_03').up.z).toBeLessThan(-0.15);
  });

  it('snaps the head back under a high blow, farther than the trunk', () => {
    const pose = struck(BACK, 'high');
    const [head, chest] = [carried(pose, 'Head'), carried(pose, 'spine_03')];
    expect(head.up.z).toBeLessThan(-0.6);
    expect(head.up.z).toBeLessThan(chest.up.z - 0.3);
  });

  it('drops him over the struck leg under a low blow, folding forward', () => {
    const pose = struck(new Vector3(0.45, 0, -0.9), 'low');
    expect(pose.pelvis[1]).toBeLessThan(-0.1);
    // Thrown to his left, it was the right leg that was struck.
    expect(pose.pelvis[0]).toBeLessThan(0);
    expect(carried(pose, 'spine_03').up.z).toBeGreaterThan(0.2);
  });

  it('throws back the sword arm, not the other, when steel meets steel', () => {
    const pose = struck(BACK, 'blade');
    expect(turnOf(pose, 'upperarm_r')).toBeGreaterThan(0.4);
    expect(turnOf(pose, 'upperarm_l')).toBeCloseTo(0);
  });

  it('gives more to a heavier blow, within limits', () => {
    const size = (force: number): number => turnOf(struck(BACK, 'high', force), 'Head');
    expect(size(1.6)).toBeGreaterThan(size(0.8));
    expect(size(9)).toBeCloseTo(size(5));
    expect(size(0)).toBeGreaterThan(0.1);
  });

  it('lays a second blow over what is left of the first, and leaves him be once both are over', () => {
    const reel = new Reel(new Quaternion(), 1);
    reel.strike(BACK, 1, 'high');
    for (let i = 0; i < 12; i++) reel.update(DT);
    const one = new Pose();
    reel.apply(one);
    reel.strike(BACK, 1, 'high');
    const two = new Pose();
    reel.apply(two);
    expect(turnOf(two, 'Head')).toBeGreaterThan(turnOf(one, 'Head'));
    reel.update(REEL.over);
    const after = new Pose();
    reel.apply(after);
    expect(after).toEqual(new Pose());
  });
});
