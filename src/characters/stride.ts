// Measures how fast a locomotion clip "walks" at normal playback, from the foot bones:
// a planted foot slides backwards relative to the body at the ground speed.
import { AnimationClip, AnimationMixer, Object3D, Vector3 } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const SAMPLES = 90;
const FEET = ['foot_l', 'foot_r'] as const;

/** Ground speed (m/s) the clip implies at time scale 1, or 0 if it cannot be measured. */
export function measureGroundSpeed(template: Object3D, clip: AnimationClip): number {
  const rig = cloneSkinned(template);
  const feet = FEET.map((name) => rig.getObjectByName(name));
  if (feet.some((f) => !f) || clip.duration <= 0) return 0;
  const mixer = new AnimationMixer(rig);
  mixer.clipAction(clip).play();

  const step = clip.duration / SAMPLES;
  const tracks: Vector3[][] = [[], []];
  for (let i = 0; i <= SAMPLES; i++) {
    mixer.setTime(i * step);
    rig.updateMatrixWorld(true);
    feet.forEach((foot, f) => tracks[f].push(foot!.getWorldPosition(new Vector3())));
  }
  mixer.stopAllAction();
  const speeds = tracks.flatMap((track) => plantedSpeeds(track, step));
  return mean(speeds);
}

/**
 * Backward speeds (characters face +Z) of a foot over the cycle, keeping only the samples
 * where it moves backwards relative to the body — that is when it is planted on the ground.
 */
export function plantedSpeeds(track: readonly Vector3[], step: number): number[] {
  const speeds: number[] = [];
  for (let i = 1; i < track.length; i++) {
    const backward = (track[i - 1].z - track[i].z) / step;
    if (backward > 0) speeds.push(backward);
  }
  return speeds;
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length;
}
