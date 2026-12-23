import { AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import { scalePelvis } from './rig';

describe('scalePelvis', () => {
  it('scales only the hip translation track and leaves the source clip untouched', () => {
    const clip = new AnimationClip('walk', 1, [
      new VectorKeyframeTrack('pelvis.position', [0, 1], [0, 0, 1, 0, 0, 2]),
      new QuaternionKeyframeTrack('spine_01.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    ]);
    const scaled = scalePelvis(clip, 1.5);
    expect(Array.from(scaled.tracks[0].values)).toEqual([0, 0, 1.5, 0, 0, 3]);
    expect(Array.from(scaled.tracks[1].values)).toEqual([0, 0, 0, 1, 0, 0, 0, 1]);
    expect(Array.from(clip.tracks[0].values)).toEqual([0, 0, 1, 0, 0, 2]);
  });
});
