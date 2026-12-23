// Walking, jogging, sprinting, backing off and side-stepping as one continuous blend, driven by how the body really
// travels. Every cycle starts at the left foot's contact, so any mix of them stays in step, and the cycle turns at
// the speed that keeps a planted foot still on the ground.
import type { ClipName } from '../variants';
import type { BakedClip } from './bakedClip';
import { Pose } from './pose';

export interface GaitClip {
  clip: ClipName;
  /** Ground speed the clip was made at, m/s, for the clip rig's leg length. */
  speed: number;
  /** Where in the clip (0..1) the left and right foot land. */
  left: number;
  right: number;
}

const JOG_SLOW: GaitClip = { clip: 'Jog_Slow_Fwd', speed: 2.6, left: 0.01, right: 0.52 };
const JOG: GaitClip = { clip: 'Jog_Fwd_Loop', speed: 5.2, left: 0.01, right: 0.51 };
const SPRINT: GaitClip = { clip: 'Sprint_Loop', speed: 7.9, left: 0.99, right: 0.5 };
const WALKS: Partial<Record<ClipName, GaitClip>> = {
  Walk_Fwd: { clip: 'Walk_Fwd', speed: 1.29, left: 0.94, right: 0.48 },
  Walk_Formal_Loop: { clip: 'Walk_Formal_Loop', speed: 0.95, left: 0.96, right: 0.46 },
};
/** Slowest first; forward's walk is the character's own. */
const BACK: readonly GaitClip[] = [
  { clip: 'Walk_Back', speed: 0.97, left: 0.82, right: 0.49 }, { clip: 'Jog_Back', speed: 1.4, left: 0.58, right: 0.12 },
];
const LEFT: readonly GaitClip[] = [
  { clip: 'Walk_Left', speed: 0.8, left: 0.08, right: 0.49 }, { clip: 'Jog_Left', speed: 1.6, left: 0.05, right: 0.61 },
];
const RIGHT: readonly GaitClip[] = [
  { clip: 'Walk_Right', speed: 0.83, left: 0.82, right: 0.6 }, { clip: 'Jog_Right', speed: 1.58, left: 0.75, right: 0.35 },
];
export const GAIT_CLIPS: readonly ClipName[] = [JOG_SLOW, JOG, SPRINT, ...BACK, ...LEFT, ...RIGHT].map((g) => g.clip);

/** Cycles per second the legs can turn over at, whatever the ground speed asks. */
const CADENCE = { slowest: 0.45, fastest: 2.3 } as const;
/** Below this speed he stands, above it he is fully stepping, m/s. */
const STANDING = 0.12;
const STEPPING = 0.6;

/** One clip's share of the blend. */
interface Part { gait: GaitClip; weight: number }

/** A foot reaching the ground during a sample. */
export type Footfall = 'left' | 'right';

export class GaitBlend {
  /** How far through the cycle he is, 0..1 from the left foot's contact. */
  private phase = 0;
  private readonly parts: Part[] = [];
  private readonly scratch = new Pose();
  private readonly forward: readonly GaitClip[];

  constructor(private readonly clips: (name: ClipName) => BakedClip, walk: ClipName, private readonly legRatio: number) {
    this.forward = [WALKS[walk] ?? WALKS.Walk_Fwd!, JOG_SLOW, JOG, SPRINT];
  }

  /**
   * Advances the cycle and lays the stepping pose over `pose` (a standing one). `left` and `ahead` are the travel
   * in the body's own frame, m/s. Returns how much he is stepping (0..1) and the feet that landed.
   */
  apply(pose: Pose, left: number, ahead: number, dt: number, landed: (foot: Footfall) => void): number {
    const speed = Math.hypot(left, ahead);
    const stepping = smoothstep((speed - STANDING) / (STEPPING - STANDING));
    if (stepping <= 0) return 0;
    this.mix(left / speed, ahead / speed, speed / this.legRatio);
    let stride = 0;
    let right = 0;
    for (const { gait, weight } of this.parts) {
      stride += weight * gait.speed * this.clips(gait.clip).duration;
      right += weight * fraction(gait.right - gait.left);
    }
    const cadence = Math.min(CADENCE.fastest, Math.max(CADENCE.slowest, speed / this.legRatio / stride));
    this.advance(cadence * dt, right, landed);
    this.lay(pose, stepping, right);
    return stepping;
  }

  /** Chooses the clips for a direction and speed: up to two directions, two speeds of each. */
  private mix(left: number, ahead: number, speed: number): void {
    this.parts.length = 0;
    this.addDirection(ahead >= 0 ? this.forward : BACK, ahead * ahead, speed);
    this.addDirection(left >= 0 ? LEFT : RIGHT, left * left, speed);
  }

  private addDirection(gaits: readonly GaitClip[], weight: number, speed: number): void {
    if (weight < 0.02) return;
    let i = 0;
    while (i < gaits.length - 2 && speed > gaits[i + 1].speed) i++;
    const [slow, fast] = [gaits[i], gaits[i + 1]];
    const k = Math.min(1, Math.max(0, (speed - slow.speed) / (fast.speed - slow.speed)));
    if (k < 1) this.parts.push({ gait: slow, weight: weight * (1 - k) });
    if (k > 0) this.parts.push({ gait: fast, weight: weight * k });
  }

  private advance(step: number, right: number, landed: (foot: Footfall) => void): void {
    const from = this.phase;
    const to = from + step;
    if (from < right && to >= right) landed('right');
    if (to >= 1) landed('left');
    this.phase = to % 1;
  }

  /**
   * Blends the parts over the standing pose. Each clip is read at the point that matches the common cycle: its own
   * left contact at 0 and its own right contact at the blend's.
   */
  private lay(pose: Pose, stepping: number, right: number): void {
    let total = 0;
    const sum = this.scratch;
    for (const { gait, weight } of this.parts) {
      const clip = this.clips(gait.clip);
      const own = fraction(gait.right - gait.left);
      const at = this.phase < right ? (this.phase / right) * own : own + ((this.phase - right) / (1 - right)) * (1 - own);
      clip.sample(fraction(gait.left + at) * clip.duration, true, PART);
      total += weight;
      if (total === weight) sum.copy(PART);
      else sum.blend(PART, weight / total);
    }
    pose.blend(sum, stepping);
  }
}

const PART = new Pose();

export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

function fraction(x: number): number {
  return x - Math.floor(x);
}
