// The hips, legs, trunk and head of a man standing to fight, laid under whatever his arms are doing with the blade: a
// boxer's living stance and, before a guard's blow, the gathering that lets the player read it. Through both, the off
// arm is tucked in. See tools/clips/fight.py for how the clips are made.
import type { ClipName } from '../variants';
import type { BakedClip } from './bakedClip';
import { maskOf, Pose } from './pose';

export const GATHER = {
  /** Moments of the gathering clips, s: all gathered, and the blow's contact (MOMENTS in fight.py). */
  gathered: 0.6,
  contact: 0.82,
  /** He drives through for this long before the blow lands, s; a short wind-up gives that half of itself. */
  drive: 0.24,
  /** The gathering takes him over this fast, s. By contact the swing's own clip has had this much of him back, */
  takes: 0.16,
  atContact: 0.5,
  /** and the rest this long after it, s. */
  leaves: 0.25,
} as const;

/** His stance is played a little faster or slower than the boxer's, by up to this. */
const PACE_SPREAD = 0.1;
/** The back-handed cut: its shoulder gathers the other way. */
const BACK_HANDED: ClipName = 'Cut_B';

const LEG = ['thigh', 'calf', 'foot', 'ball'];
const whole = (...bones: string[]): Record<string, number> => Object.fromEntries(bones.map((bone) => [bone, 1]));
/** Hips, legs, trunk and head: what a stance gives under any move. */
const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', ...LEG.flatMap((bone) => [`${bone}_l`, `${bone}_r`])];
const LEGS_AND_TRUNK = maskOf(whole(...TRUNK));
/** The same and the off arm, which holds nothing: on guard, gathering, and coming back from a cut. The sword arm never. */
const WITH_OFF_ARM = maskOf(whole(...TRUNK, 'clavicle_l', 'upperarm_l', 'lowerarm_l'));

/** How much of him the gathering has, and which moment of it he shows, with a blow due in `left` s of a wind-up of `of`. */
export function gathering(left: number, of: number): { share: number; moment: number } {
  const drive = Math.min(GATHER.drive, of / 2);
  if (left < drive) {
    const through = 1 - left / drive;
    return { share: 1 + (GATHER.atContact - 1) * through, moment: GATHER.gathered + (GATHER.contact - GATHER.gathered) * through };
  }
  const gone = of - left;
  return { share: Math.min(1, gone / GATHER.takes), moment: (GATHER.gathered * gone) / (of - drive) };
}

export class FightStance {
  /** Where in its loop his stance is, s: no two men's are together. */
  time: number;
  private readonly pace: number;
  private readonly layer = new Pose();
  private coming: { left: number; of: number; swing: ClipName } | null = null;
  private clip: ClipName = 'Fight_Gather';
  private moment = 0;
  private share = 0;

  constructor(private readonly clips: (name: ClipName) => BakedClip, pace = 1, rand: () => number = Math.random) {
    this.time = rand() * 100;
    this.pace = pace * (1 + (rand() * 2 - 1) * PACE_SPREAD);
  }

  /** He is in the middle of gathering for a blow. */
  get gathers(): boolean {
    return this.share > 0.5;
  }

  /** A blow of the clip `swing` is due in `left` s of a wind-up of `of` s. Told every frame of the wind-up. */
  due(left: number, of: number, swing: ClipName): void {
    this.coming = { left, of, swing };
  }

  advance(dt: number): void {
    this.time += dt * this.pace;
    if (this.coming) {
      const { left, of, swing } = this.coming;
      this.clip = swing === BACK_HANDED ? 'Fight_Gather_Back' : 'Fight_Gather';
      ({ share: this.share, moment: this.moment } = gathering(left, of));
      this.coming = null;
      return;
    }
    // The blow has landed, or it was beaten out of him: he follows through and lets go.
    this.moment += dt;
    this.share = Math.max(0, this.share - (dt * GATHER.atContact) / GATHER.leaves);
  }

  /** Puts his stance's hips, legs, trunk and head on `pose`, `share` of the way; with `offArm`, that too. */
  lay(pose: Pose, share = 1, offArm = false): void {
    if (share <= 0) return;
    this.clips('Fight_Stance').sample(this.time, true, this.layer);
    pose.blend(this.layer, share, offArm ? WITH_OFF_ARM : LEGS_AND_TRUNK);
  }

  /** Puts the gathering for a blow that is on its way on `pose`, over whatever plays. */
  gather(pose: Pose): void {
    if (this.share <= 0) return;
    this.clips(this.clip).sample(this.moment, false, this.layer);
    pose.blend(this.layer, this.share, WITH_OFF_ARM);
  }
}
