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
/** Creeping is one pace, forward: he turns the way he goes. */
const CREEP: GaitClip = { clip: 'Sneak_Fwd', speed: 1.03, left: 0, right: 0.52 };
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
export const GAIT_CLIPS: readonly ClipName[] = [JOG_SLOW, JOG, SPRINT, CREEP, ...BACK, ...LEFT, ...RIGHT].map((g) => g.clip);

/** Cycles per second the legs can turn over at, whatever the ground speed asks. */
const CADENCE = { slowest: 0.45, fastest: 2.3 } as const;
/**
 * How often a runner's legs turn over at a speed, [m/s for the clip rig's legs, cycles per second]: about 2.8 steps a
 * second at a jog, 3.2 flat out. The run clips bound along at 4.9 to 5.3 m a cycle, so their stride is cut down to this.
 */
const TURNOVER: ReadonlyArray<readonly [speed: number, cycles: number]> = [[2.6, 1.36], [4.5, 1.4], [5.8, 1.58], [6.4, 1.65]];
/** The jog gives way to the sprint between these speeds, m/s. */
const SPRINTS = { from: 4.6, full: 6 } as const;
/** Below this speed he stands, above it he is fully stepping, m/s. */
const STANDING = 0.12;
const STEPPING = 0.6;
/** His body can change pace in a few frames; his legs take up the new pace and direction this quickly, 1/s. */
const FLOW_FOLLOW = 13;
/** Even when a wall stops him dead, his legs change pace no faster than this, m/s²: they swing in, they do not jump. */
const FLOW_MOST = 30;
/** He stands with his left foot a little ahead, so the right one takes the first step: where in the cycle the feet are like that. */
const FIRST_STEP = 0.16;
/** Shortest time from standing to a full step, or back, s. */
const STEP_IN = 0.16;
/**
 * Checking a run, he strides out against it instead of pattering: with a foot out in front the cycle slows to this
 * share, over this window either side of a landing (share of a step), when he loses more than this much speed, m/s².
 */
const CHECK = { pace: 0.35, window: 0.3, from: 5, full: 11 } as const;

/** One clip's share of the blend. */
interface Part { gait: GaitClip; weight: number }

/** A foot reaching the ground during a sample. */
export type Footfall = 'left' | 'right';

export class GaitBlend {
  /** His legs creep, whichever way he goes. */
  creeping = false;
  /** How far through the cycle he is, 0..1 from the left foot's contact. */
  private phase = 0;
  /** The travel his legs show (own frame, m/s), following the body's. */
  private left = 0;
  private ahead = 0;
  /** How far he is into stepping, 0..1, before easing. */
  private stepping = 0;
  private resting = true;
  /** How hard he is checking himself, 0..1. */
  private checking = 0;
  private readonly parts: Part[] = [];
  private readonly scratch = new Pose();
  private readonly forward: readonly GaitClip[];

  constructor(private readonly clips: (name: ClipName) => BakedClip, walk: ClipName, private readonly legRatio: number) {
    this.forward = [WALKS[walk] ?? WALKS.Walk_Fwd!, JOG_SLOW];
  }

  get at(): number {
    return this.phase;
  }

  /** The legs take the stride up from here, in full step: a clip has brought them to it. */
  enter(phase: number): void {
    this.phase = phase;
    this.stepping = 1;
    this.resting = true;
  }

  /** Another move has the legs: when they step again they start at the pace of the moment (an inertial blend hides it). */
  rest(): void {
    this.resting = true;
  }

  /**
   * Advances the cycle and lays the stepping pose over `pose` (a standing one). `left` and `ahead` are the travel
   * in the body's own frame, m/s. Calls `landed` for each foot that comes down.
   */
  apply(pose: Pose, left: number, ahead: number, dt: number, landed: (foot: Footfall) => void): void {
    const speed = Math.hypot(left, ahead);
    this.follow(left, ahead, speed, dt);
    if (this.stepping <= 0) return;
    const shown = Math.hypot(this.left, this.ahead);
    if (shown > 1e-3) this.mix(this.left / shown, this.ahead / shown, shown / this.legRatio);
    let stride = 0;
    let right = 0;
    for (const { gait, weight } of this.parts) {
      stride += weight * gait.speed * this.clips(gait.clip).duration;
      right += weight * fraction(gait.right - gait.left);
    }
    const cadence = Math.min(CADENCE.fastest, Math.max(CADENCE.slowest, speed / this.legRatio / stride));
    this.advance(cadence * dt * this.stridingOut(right), right, landed);
    this.lay(pose, smoothstep(this.stepping), right);
  }

  /** Slows the cycle while a foot is out in front of a man who is stopping hard. */
  private stridingOut(right: number): number {
    if (this.checking <= 0) return 1;
    const half = this.phase < right ? this.phase / right : (this.phase - right) / (1 - right);
    const near = 1 - smoothstep(Math.min(half, 1 - half) / CHECK.window);
    return 1 - (1 - CHECK.pace) * near * this.checking;
  }

  private follow(left: number, ahead: number, speed: number, dt: number): void {
    const lost = dt > 0 && !this.resting ? (Math.hypot(this.left, this.ahead) - speed) * FLOW_FOLLOW : 0;
    this.checking = smoothstep((lost - CHECK.from) / (CHECK.full - CHECK.from));
    const goal = Math.min(1, Math.max(0, (speed - STANDING) / (STEPPING - STANDING)));
    if (this.stepping <= 0) this.phase = FIRST_STEP;
    const change = Math.hypot(left - this.left, ahead - this.ahead);
    const k = this.resting || this.stepping <= 0 ? 1
      : Math.min(1 - Math.exp(-FLOW_FOLLOW * dt), change > 0 ? (FLOW_MOST * dt) / change : 1);
    this.left += (left - this.left) * k;
    this.ahead += (ahead - this.ahead) * k;
    const most = this.resting ? 1 : dt / STEP_IN;
    this.stepping += Math.min(most, Math.max(-most, goal - this.stepping));
    this.resting = false;
  }

  /** Chooses the clips for a direction and speed: up to two directions, two speeds of each. */
  private mix(left: number, ahead: number, speed: number): void {
    this.parts.length = 0;
    if (this.creeping) {
      this.parts.push({ gait: CREEP, weight: 1 });
      return;
    }
    this.addDirection(ahead >= 0 ? this.forward : BACK, ahead * ahead, speed);
    this.addDirection(left >= 0 ? LEFT : RIGHT, left * left, speed);
  }

  private addDirection(gaits: readonly GaitClip[], weight: number, speed: number): void {
    if (weight < 0.02) return;
    if (gaits === this.forward && speed > JOG_SLOW.speed) {
      this.addRun(weight, speed);
      return;
    }
    let i = 0;
    while (i < gaits.length - 2 && speed > gaits[i + 1].speed) i++;
    const [slow, fast] = [gaits[i], gaits[i + 1]];
    const k = Math.min(1, Math.max(0, (speed - slow.speed) / (fast.speed - slow.speed)));
    if (k < 1) this.parts.push({ gait: slow, weight: weight * (1 - k) });
    if (k > 0) this.parts.push({ gait: fast, weight: weight * k });
  }

  /** A run: enough of the slow jog's short step in it that the legs turn over as a runner's do. */
  private addRun(weight: number, speed: number): void {
    const stride = (gait: GaitClip): number => gait.speed * this.clips(gait.clip).duration;
    const sprint = smoothstep((speed - SPRINTS.from) / (SPRINTS.full - SPRINTS.from));
    const long = stride(JOG) + (stride(SPRINT) - stride(JOG)) * sprint;
    const short = stride(JOG_SLOW);
    const k = Math.min(1, Math.max(0, (speed / turnover(speed) - short) / (long - short)));
    for (const [gait, share] of [[JOG_SLOW, 1 - k], [JOG, k * (1 - sprint)], [SPRINT, k * sprint]] as const) {
      if (share > 0) this.parts.push({ gait, weight: weight * share });
    }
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

function turnover(speed: number): number {
  const next = TURNOVER.findIndex(([at]) => speed < at);
  if (next <= 0) return TURNOVER[next < 0 ? TURNOVER.length - 1 : 0][1];
  const [[from, slow], [to, fast]] = [TURNOVER[next - 1], TURNOVER[next]];
  return slow + ((fast - slow) * (speed - from)) / (to - from);
}

export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

function fraction(x: number): number {
  return x - Math.floor(x);
}
