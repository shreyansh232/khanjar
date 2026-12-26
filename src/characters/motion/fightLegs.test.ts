// What the animator gives a fighter's legs: the living stance under a raised blade, and when his feet are a fighter's.
import { AnimationClip, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import type { AnimName } from '../../core/types';
import type { ClipName } from '../variants';
import { Animator, type MoveSet } from './animator';
import { BakedClip } from './bakedClip';
import { boneIndex, Pose } from './pose';

const DT = 1 / 60;
const STILL = { left: 0, ahead: 0, up: 0 };
const X = new Vector3(1, 0, 0);
/** How far each clip turns the thigh and the sword arm, rad. */
const TURNS: Record<string, [number, number]> = {
  guard: [0.1, 0.5], Fight_Stance: [0.4, 0], Fight_Gather: [0.9, 0], heavy: [1.2, 0.8], Walk_Fwd: [0.7, 0.2], idle: [0, 0],
};

function clip(name: ClipName): BakedClip {
  const [leg, arm] = TURNS[name] ?? [0, 0];
  const turn = (bone: string, angle: number): QuaternionKeyframeTrack => {
    const q = new Quaternion().setFromAxisAngle(X, angle).toArray();
    return new QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 2], [...q, ...q]);
  };
  return new BakedClip(new AnimationClip(name, 2, [
    turn('thigh_l', leg), turn('upperarm_r', arm), new VectorKeyframeTrack('pelvis.position', [0, 2], [0, 1, 0, 0, 1, 0]),
  ]), new Object3D());
}

function moves(): MoveSet {
  const made = new Map<ClipName, BakedClip>();
  return {
    of: (anim: AnimName) => (anim === 'walk' ? 'Walk_Fwd' : anim) as ClipName,
    clip: (name) => made.get(name) ?? made.set(name, clip(name)).get(name)!,
  };
}

const angleOf = (pose: Pose, bone: string): number => {
  const at = boneIndex(bone) * 4;
  return 2 * Math.atan2(pose.rotations[at], pose.rotations[at + 3]);
};

/** An animator that has played `anim` for `seconds`, going `ahead` m/s. */
function played(anim: AnimName, seconds: number, ahead = 0, once = false): Animator {
  const a = new Animator(moves(), 1, () => undefined);
  a.play(anim, once, 0.1);
  for (let t = 0; t < seconds; t += DT) a.update(DT, { ...STILL, ahead });
  return a;
}

describe('a fighter on guard', () => {
  it('stands on the living stance’s legs and keeps the guard clip’s arms', () => {
    const a = played('guard', 0.5);
    expect(angleOf(a.pose, 'thigh_l')).toBeCloseTo(0.4, 2);
    expect(angleOf(a.pose, 'upperarm_r')).toBeCloseTo(0.5, 2);
    expect(a.fighting).toBe(true);
  });

  it('steps as a fighter at a fighting pace and strides only in a hurry', () => {
    expect(played('guard', 0.8, 1.9).fighting).toBe(true);
    expect(played('guard', 0.8, -1.4).fighting).toBe(true);
    expect(played('guard', 0.8, 3.6).fighting).toBe(false);
  });

  it('is not a fighter’s feet that walk or stand at ease', () => {
    expect(played('walk', 0.3, 1.3).fighting).toBe(false);
    expect(played('idle', 0.3).fighting).toBe(false);
  });

  it('takes him back from a swing that would leave him crouched and flung open, once the blade has landed', () => {
    // Contact is at 0.42 s of the clip.
    const during = played('heavy', 0.4, 0, true);
    expect(angleOf(during.pose, 'thigh_l')).toBeCloseTo(1.2, 2);
    expect(angleOf(during.pose, 'upperarm_r')).toBeCloseTo(0.8, 2);
    expect(during.fighting).toBe(false);
    const after = played('heavy', 1.3, 0, true);
    expect(angleOf(after.pose, 'thigh_l')).toBeCloseTo(0.4, 2);
    // Most of the way from the swing's arm (0.8) to the guard's (0.5).
    expect(angleOf(after.pose, 'upperarm_r')).toBeCloseTo(0.56, 2);
    expect(after.fighting).toBe(true);
  });

  it('gathers for a blow he is told of, and on his feet', () => {
    const a = played('guard', 0.3);
    for (let left = 0.8; left > 0.35; left -= DT) {
      a.gather(left, 0.8, 'heavy');
      a.update(DT, STILL);
    }
    expect(angleOf(a.pose, 'thigh_l')).toBeCloseTo(0.9, 2);
    expect(angleOf(a.pose, 'upperarm_r')).toBeCloseTo(0.5, 2);
    expect(a.fighting).toBe(true);
  });
});
