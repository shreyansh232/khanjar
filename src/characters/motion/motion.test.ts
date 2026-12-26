import { AnimationClip, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import type { AnimName } from '../../core/types';
import type { ClipName } from '../variants';
import { Animator, type MoveSet } from './animator';
import { BakedClip } from './bakedClip';
import { secondsTo } from './clipTable';
import { boneIndex, Pose } from './pose';
import { Posture, POSTURE } from './posture';

const DT = 1 / 60;
const HEAD = boneIndex('Head') * 4;
const X = new Vector3(1, 0, 0);
const STILL = { left: 0, ahead: 0, up: 0 };
/** A trunk of four equal joints, straight up. */
const SPINE = [1, 2, 3, 4].map(() => new Vector3(0, 0.12, 0));
const AHEAD = new Vector3(0, 0, 1);

/** A clip in which the head nods from 0 to `nod` rad and the hips sit at `height`. */
function clip(name: string, seconds: number, nod: number, height = 1): BakedClip {
  const to = new Quaternion().setFromAxisAngle(X, nod);
  return new BakedClip(new AnimationClip(name, seconds, [
    new QuaternionKeyframeTrack('Head.quaternion', [0, seconds], [0, 0, 0, 1, ...to.toArray()]),
    new VectorKeyframeTrack('pelvis.position', [0, seconds], [0, height, 0, 0, height, 0]),
  ]), new Object3D());
}

const nodOf = (pose: Pose): number => 2 * Math.atan2(pose.rotations[HEAD], pose.rotations[HEAD + 3]);

function moves(): MoveSet {
  const clips = new Map<string, BakedClip>();
  return {
    of: (anim: AnimName) => (anim === 'walk' ? 'Walk_Fwd' : anim) as ClipName,
    clip: (name) => {
      if (!clips.has(name)) clips.set(name, clip(name, 1, name === 'stab' as ClipName ? 1 : 0, name === 'Walk_Fwd' ? 0.9 : 1));
      return clips.get(name)!;
    },
  };
}

describe('BakedClip', () => {
  it('reads between its samples, wraps when looping and holds its ends otherwise', () => {
    const pose = new Pose();
    const nod = clip('nod', 1, 1);
    nod.sample(0.5, false, pose);
    expect(nodOf(pose)).toBeCloseTo(0.5, 2);
    nod.sample(1.25, true, pose);
    expect(nodOf(pose)).toBeCloseTo(0.25, 2);
    nod.sample(9, false, pose);
    expect(nodOf(pose)).toBeCloseTo(1, 2);
  });
});

describe('the roll', () => {
  it('goes along the floor, whatever height the clip was made at', () => {
    const rig = new Object3D();
    const pelvis = new Object3D();
    pelvis.name = 'pelvis';
    rig.add(pelvis);
    const lifted = [0, 1.2, 0, 0, 0.4, 0];
    const roll = new BakedClip(new AnimationClip('Roll', 1, [new VectorKeyframeTrack('pelvis.position', [0, 1], lifted)]), rig);
    const pose = new Pose();
    for (const time of [0, 0.5, 1]) {
      roll.sample(time, false, pose);
      expect(pose.pelvis[1]).toBeCloseTo(0.11, 2);
    }
  });
});

describe('Animator', () => {
  it('never jumps from one move to the next, and arrives', () => {
    const a = new Animator(moves(), 1, () => undefined);
    a.update(DT, STILL);
    a.play('stab', true, 0.1);
    let last = 0;
    for (let t = 0; t < 1.2; t += DT) {
      a.update(DT, STILL);
      expect(Math.abs(nodOf(a.pose) - last)).toBeLessThan(0.06);
      last = nodOf(a.pose);
    }
    expect(last).toBeCloseTo(1, 2);
  });

  it('starts in its first move, not on the way there from nothing', () => {
    const animator = new Animator(moves(), 1, () => undefined);
    animator.play('guard', false, 0.2);
    animator.update(DT, STILL);
    expect(animator.pose.pelvis[1]).toBeCloseTo(1, 2);
  });

  it('lets a blow recover before it returns to the stance, unless he walks off', () => {
    for (const [travel, name] of [[STILL, 'stab'], [{ ...STILL, ahead: 1.3 }, 'idle']] as const) {
      const a = new Animator(moves(), 1, () => undefined);
      a.play('stab', true, 0.1);
      a.update(DT, STILL);
      a.play('idle', false, 0.2);
      a.update(DT, travel);
      expect(a.name).toBe(name);
    }
  });

  it('keeps a struck man down in his fighting stance, however the hit clip or a walk would stand him up', () => {
    const clips = moves();
    const heights: Record<string, number> = { guard: 0.75, Fight_Stance: 0.75, hitChest: 0.95, 'Walk_Fwd': 0.9 };
    const at = new Map(Object.entries(heights).map(([name, height]) => [name, clip(name, 1, 0, height)]));
    const a = new Animator({ ...clips, clip: (name) => at.get(name) ?? clips.clip(name) }, 1, () => undefined);
    a.play('guard', false, 0);
    for (let i = 0; i < 3; i++) a.update(DT, STILL);
    a.play('hitChest', true, 0.1);
    for (let t = 0; t < 0.4; t += DT) {
      a.update(DT, { ...STILL, ahead: -1.2 });
      expect(a.pose.pelvis[1]).toBeCloseTo(0.75, 2);
    }
  });

  it('does not snap from falling to tucked when a hand on a ledge stops his fall', () => {
    const clips = moves();
    const arc = clip('jump', 1, 1);
    const a = new Animator({ ...clips, clip: (name) => (name === 'jump' as ClipName ? arc : clips.clip(name)) }, 1, () => undefined);
    a.play('jump', true, 0);
    for (let t = 0; t < 1; t += DT) a.update(DT, { ...STILL, up: -6 });
    let last = nodOf(a.pose);
    const falling = last;
    for (let t = 0; t < 0.4; t += DT) {
      a.update(DT, STILL);
      expect(Math.abs(nodOf(a.pose) - last)).toBeLessThan(0.2);
      last = nodOf(a.pose);
    }
    expect(falling - last).toBeGreaterThan(0.4);
  });

  it('steps as fast as he travels, a footfall for each foot', () => {
    const count = (ahead: number): number => {
      let steps = 0;
      const a = new Animator(moves(), 1, () => { steps++; });
      a.play('walk', false, 0);
      for (let t = 0; t < 4; t += DT) a.update(DT, { ...STILL, ahead });
      return steps;
    };
    expect(count(0)).toBe(0);
    expect(count(1.29)).toBeCloseTo(8, -1);
    expect(count(2)).toBeGreaterThan(count(1));
  });

  it('turns his legs over as often as a real man does at each pace', () => {
    const perSecond = (ahead: number): number => {
      const landings: number[] = [];
      let t = 0;
      const a = new Animator(moves(), 1, () => { landings.push(t); });
      a.play('walk', false, 0);
      for (; t < 6; t += DT) a.update(DT, { ...STILL, ahead });
      const steady = landings.filter((at) => at > 1);
      return (steady.length - 1) / (steady[steady.length - 1] - steady[0]);
    };
    for (const [speed, least, most] of [[1.5, 1.6, 2.1], [4.8, 2.65, 2.95], [6.2, 3.05, 3.35]]) {
      expect(perSecond(speed), `at ${speed} m/s`).toBeGreaterThan(least);
      expect(perSecond(speed), `at ${speed} m/s`).toBeLessThan(most);
    }
  });
});

describe('Posture', () => {
  const posed = (accel: Vector3, before: (p: Posture) => void = () => undefined, seconds = 0.2): Pose => {
    const posture = new Posture(new Quaternion(), 1, SPINE, AHEAD);
    const pose = new Pose();
    pose.pelvis[1] = 1;
    before(posture);
    for (let t = 0; t < seconds - 1e-6; t += DT * 2) posture.update(DT * 2, accel, 0, null, { standing: true, upright: true, headFree: false });
    posture.apply(pose);
    return pose;
  };

  it('leans into a push off and back against a stop, about the feet', () => {
    expect(posed(new Vector3(0, 0, 12)).pelvis[2]).toBeGreaterThan(0.05);
    expect(posed(new Vector3(0, 0, -12)).pelvis[2]).toBeLessThan(-0.05);
  });

  it('gives at the knees under a landing', () => {
    const still = new Vector3();
    expect(posed(still, (p) => p.land(9)).pelvis[1]).toBeLessThan(posed(still).pelvis[1] - 0.12);
  });

  it('keeps his hips down while he steps about on guard, and lets him run upright', () => {
    const hips = (speed: number): number => {
      const posture = new Posture(new Quaternion(), 1, SPINE, AHEAD);
      const pose = new Pose();
      pose.pelvis[1] = 1;
      for (let t = 0; t < 0.5; t += DT) posture.update(DT, new Vector3(), speed, null, { standing: true, upright: true, headFree: false, crouch: 0.2 });
      posture.apply(pose);
      return pose.pelvis[1];
    };
    expect(hips(1.2)).toBeCloseTo(1 - 0.2 * POSTURE.stanceKept, 2);
    expect(hips(5)).toBeCloseTo(1, 2);
  });

  it('tips the way a blow drives him, and is himself again soon after', () => {
    const spine = boneIndex('spine_02') * 4;
    const after = (seconds: number): number => posed(new Vector3(), (p) => p.strike(new Vector3(0, 0, -1), 1), seconds).rotations[spine];
    expect(after(0.1)).toBeLessThan(-0.03);
    expect(Math.abs(after(0.6))).toBeLessThan(0.01);
  });

  it('gives under a blow at once: the very frame of contact shows it', () => {
    const struck = (blow: boolean): Pose => {
      const posture = new Posture(new Quaternion(), 1, SPINE, AHEAD);
      const pose = new Pose();
      pose.pelvis[1] = 1;
      if (blow) posture.strike(new Vector3(0, 0, -1), 1);
      // The game all but stands still on that frame.
      posture.update(DT * 0.04, new Vector3(), 0, null, { standing: true, upright: true, headFree: false });
      posture.apply(pose);
      return pose;
    };
    expect(struck(true).rotations[boneIndex('spine_02') * 4]).toBeLessThan(-0.015);
    expect(struck(true).pelvis[1]).toBeLessThan(struck(false).pelvis[1] - 0.01);
  });

  it('brings a trunk the clip bows too deeply back up, and leaves a slight lean alone', () => {
    const leanAfter = (bow: number): number => {
      const posture = new Posture(new Quaternion(), 1, SPINE, AHEAD);
      const pose = new Pose();
      new Quaternion().setFromAxisAngle(X, bow).toArray(pose.rotations, 0);
      posture.apply(pose);
      const chest = new Quaternion();
      for (const bone of ['pelvis', 'spine_01', 'spine_02', 'spine_03']) {
        chest.multiply(new Quaternion().fromArray(pose.rotations, boneIndex(bone) * 4));
      }
      return 2 * Math.atan2(chest.x, chest.w);
    };
    expect(leanAfter(1)).toBeLessThan(0.6);
    expect(leanAfter(0.3)).toBeCloseTo(0.3, 1);
  });

  it('lifts a hanging face to what he looks at, but not when a blow has his head', () => {
    /** How far below level he looks, rad, when the clip hangs his head by `hang`. */
    const faceAfter = (hang: number, headFree: boolean, look: Vector3 | null = null): number => {
      const posture = new Posture(new Quaternion(), 1, SPINE, AHEAD);
      const pose = new Pose();
      new Quaternion().setFromAxisAngle(X, hang).toArray(pose.rotations, boneIndex('Head') * 4);
      for (let i = 0; i < 120; i++) posture.update(DT, new Vector3(), 1.5, look, { standing: true, upright: true, headFree });
      posture.apply(pose);
      const head = new Quaternion();
      for (const bone of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']) {
        head.multiply(new Quaternion().fromArray(pose.rotations, boneIndex(bone) * 4));
      }
      return -Math.asin(AHEAD.clone().applyQuaternion(head).y);
    };
    expect(faceAfter(0.6, true)).toBeCloseTo(POSTURE.bowedHead, 1);
    expect(faceAfter(0.6, true, new Vector3(0, -1.2, 4))).toBeCloseTo(Math.atan(0.3) + POSTURE.bowedHead, 1);
    expect(faceAfter(0.6, false)).toBeCloseTo(0.6, 1);
    expect(faceAfter(-0.3, true)).toBeCloseTo(-0.3, 1);
  });
});

describe('clip timing', () => {
  it('counts the real seconds to a clip time through a slow wind-up', () => {
    expect(secondsTo('heavy', 0.42)).toBeCloseTo(0.7);
    expect(secondsTo('slash1', 0.245)).toBeCloseTo(0.18);
  });
});
