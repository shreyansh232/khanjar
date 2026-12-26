import { AnimationClip, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ARCHETYPES, READ } from '../../combat/tuning';
import type { ClipName } from '../variants';
import { BakedClip } from './bakedClip';
import { FightStance, GATHER, gathering } from './fightStance';
import { boneIndex, Pose } from './pose';

const DT = 1 / 60;
const X = new Vector3(1, 0, 0);
const BONES = ['spine_02', 'thigh_l', 'upperarm_r', 'upperarm_l'];
const WINDUPS = [READ.answer, ...Object.values(ARCHETYPES).map((stats) => stats.windup)];

/** A clip that holds the trunk, a leg and an arm all turned by `angle`. */
function held(angle: number): BakedClip {
  const turn = new Quaternion().setFromAxisAngle(X, angle).toArray();
  const tracks = BONES.map((bone) => new QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 2], [...turn, ...turn]));
  return new BakedClip(new AnimationClip('held', 2, tracks), new Object3D());
}

const ANGLES: Partial<Record<ClipName, number>> = { Fight_Stance: 0.2, Fight_Gather: 0.6, Fight_Gather_Back: -0.6 };
const stance = (rand = 0.5): FightStance => new FightStance((name) => held(ANGLES[name] ?? 0), 1, () => rand);
const angleOf = (pose: Pose, bone: string): number => {
  const at = boneIndex(bone) * 4;
  return 2 * Math.atan2(pose.rotations[at], pose.rotations[at + 3]);
};

describe('the gathering for a blow', () => {
  it.each(WINDUPS)('runs from his stance to the blow without a stop, over a wind-up of %s s', (of) => {
    let last = gathering(of, of);
    expect(last).toEqual({ share: 0, moment: 0 });
    for (let left = of - DT; left > 0; left -= DT) {
      const now = gathering(left, of);
      expect(now.moment).toBeGreaterThan(last.moment);
      // A moment of the clip goes by at least a third as fast as the boxer's: nothing is held.
      expect((now.moment - last.moment) / DT).toBeGreaterThan(0.33);
      expect(Math.abs(now.share - last.share)).toBeLessThan(0.2);
      last = now;
    }
    const end = gathering(0, of);
    expect(end.moment).toBeCloseTo(GATHER.contact);
    expect(end.share).toBeCloseTo(GATHER.atContact);
  });

  it('has him all gathered when the drive starts', () => {
    expect(gathering(GATHER.drive, 0.8).moment).toBeCloseTo(GATHER.gathered);
    expect(gathering(GATHER.drive, 0.8).share).toBe(1);
  });
});

describe('FightStance', () => {
  it('gives the legs and trunk and leaves the arms to the blade, but for the off arm where asked', () => {
    const [swinging, guarding] = [new Pose(), new Pose()];
    stance().lay(swinging);
    stance().lay(guarding, 1, true);
    for (const pose of [swinging, guarding]) {
      expect(angleOf(pose, 'thigh_l')).toBeCloseTo(0.2);
      expect(angleOf(pose, 'spine_02')).toBeCloseTo(0.2);
      expect(angleOf(pose, 'upperarm_r')).toBe(0);
    }
    expect(angleOf(swinging, 'upperarm_l')).toBe(0);
    expect(angleOf(guarding, 'upperarm_l')).toBeCloseTo(0.2);
  });

  it('gathers while a blow is told of, the other way for a back-handed one, and lets go after it', () => {
    for (const [swing, angle] of [['Cut_Overhead', 0.6], ['Cut_B', -0.6]] as const) {
      const s = stance();
      for (let left = 0.8; left > 0.3; left -= DT) {
        s.due(left, 0.8, swing);
        s.advance(DT);
      }
      const gathered = new Pose();
      s.gather(gathered);
      expect(s.gathers).toBe(true);
      expect(angleOf(gathered, 'thigh_l')).toBeCloseTo(angle, 2);
      // The off arm gathers with him; the sword arm is the swing's.
      expect(angleOf(gathered, 'upperarm_l')).toBeCloseTo(angle, 2);
      expect(angleOf(gathered, 'upperarm_r')).toBe(0);
      for (let t = 0; t < GATHER.leaves * 2; t += DT) s.advance(DT);
      const after = new Pose();
      s.gather(after);
      expect(s.gathers).toBe(false);
      expect(angleOf(after, 'thigh_l')).toBe(0);
    }
  });

  it('never has two men in step', () => {
    const [one, other] = [stance(0.2), stance(0.7)];
    expect(Math.abs(one.time - other.time)).toBeGreaterThan(1);
    const apart = one.time - other.time;
    one.advance(5);
    other.advance(5);
    expect(one.time - other.time).not.toBeCloseTo(apart, 1);
  });

  it('plays a heavy man’s slower', () => {
    const [light, heavy] = [1, 0.6].map((pace) => new FightStance(() => held(0), pace, () => 0.5));
    const from = [light.time, heavy.time];
    light.advance(5);
    heavy.advance(5);
    expect(heavy.time - from[1]).toBeCloseTo((light.time - from[0]) * 0.6);
  });
});
