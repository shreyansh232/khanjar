// A clip sampled once into a flat table of poses at a fixed rate. Playing it is then two table rows and a blend per
// bone, for any number of characters, at any time and in any order.
import type { AnimationClip, Object3D } from 'three';
import { BONE_COUNT, BONES, nlerp, type Pose } from './pose';

const FPS = 30;

export class BakedClip {
  readonly duration: number;
  private readonly frames: number;
  private readonly rotations: Float32Array;
  private readonly pelvis: Float32Array;

  /** `rest` supplies the bones the clip does not move. */
  constructor(clip: AnimationClip, rest: Object3D) {
    this.duration = clip.duration;
    this.frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
    this.rotations = new Float32Array(this.frames * BONE_COUNT * 4);
    this.pelvis = new Float32Array(this.frames * 3);
    BONES.forEach((name, b) => this.bakeBone(clip, rest, name, b));
    this.bakePelvis(clip, rest);
  }

  /** Writes the pose at `time` seconds (wrapped when `loop`, held at the ends otherwise) into `out`. */
  sample(time: number, loop: boolean, out: Pose): void {
    const wrapped = loop ? ((time % this.duration) + this.duration) % this.duration : Math.min(this.duration, Math.max(0, time));
    const at = (wrapped / this.duration) * (this.frames - 1);
    const row = Math.min(this.frames - 2, Math.floor(at));
    const k = at - row;
    const width = BONE_COUNT * 4;
    out.rotations.set(this.rotations.subarray(row * width, (row + 1) * width));
    for (let b = 0; b < BONE_COUNT; b++) nlerp(out.rotations, b * 4, this.rotations, (row + 1) * width + b * 4, k);
    for (let i = 0; i < 3; i++) {
      const from = this.pelvis[row * 3 + i];
      out.pelvis[i] = from + (this.pelvis[(row + 1) * 3 + i] - from) * k;
    }
  }

  private bakeBone(clip: AnimationClip, rest: Object3D, name: string, b: number): void {
    const track = clip.tracks.find((t) => t.name === `${name}.quaternion`);
    const read = track?.InterpolantFactoryMethodLinear(new Float32Array(4));
    const still = rest.getObjectByName(name)?.quaternion.toArray() ?? [0, 0, 0, 1];
    for (let f = 0; f < this.frames; f++) {
      this.rotations.set(read ? read.evaluate(this.timeOf(f)) : still, (f * BONE_COUNT + b) * 4);
    }
  }

  private bakePelvis(clip: AnimationClip, rest: Object3D): void {
    const read = clip.tracks.find((t) => t.name === 'pelvis.position')?.InterpolantFactoryMethodLinear(new Float32Array(3));
    const still = rest.getObjectByName('pelvis')?.position.toArray() ?? [0, 0, 0];
    for (let f = 0; f < this.frames; f++) this.pelvis.set(read ? read.evaluate(this.timeOf(f)) : still, f * 3);
  }

  private timeOf(frame: number): number {
    return (frame / (this.frames - 1)) * this.duration;
  }
}
