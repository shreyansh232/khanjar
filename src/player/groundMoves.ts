// Setting off and pulling up: captured starts and stops, laid over a body that code drives. A clip is shown by the
// ground he has covered or still has to go, so his feet stay where he puts them, and any other key breaks it off.
import { GROUND_CLIPS, type GroundClip } from '../characters/motion/groundClips';
import type { GroundAnim } from '../core/types';
import { wrapAngle } from './locomotion';
import type { PlayerFigure } from './figure';

export const GROUND = {
  /** Slower than this he stands, and a run may set off from it, m/s. */
  standing: 0.6,
  /** A start is for a run asked within this of where he faces, rad; turned this far off its line, it is broken off. */
  ahead: 0.7,
  swerve: 0.45,
  /** A start is over for a man who loses this much speed in it (he ran into something), m/s. */
  checked: 1,
  /** Letting go faster than this is a stop worth showing; faster than `ran` a run's, than `sprinted` a sprint's, m/s. */
  stops: 1,
  ran: 2.6,
  sprinted: 5.4,
  /** Come down to this he has arrived, and the clip settles him in its own time, m/s. */
  arrived: 0.2,
  /** Seconds a start and a stop blend in over. */
  fade: 0.12,
} as const;

/** What the keys ask of his legs this frame, and what the body does about it. */
export interface Ground {
  /** Ground speed after this frame's step, m/s. */
  speed: number;
  moving: boolean;
  running: boolean;
  /** Which way he faces, and how far off it the keys ask him to go, rad. */
  heading: number;
  off: number;
  /** On the ground, his own man: not fighting, not gathering himself for a jump. */
  free: boolean;
  /** What he is braking at when no key is down, m/s². */
  brake: number;
}

/** The stops, the fastest first: from what speed each is, and its clip for either foot. */
const STOPS: ReadonlyArray<{ from: number; clip: GroundClip; anim: GroundAnim; mirrored: GroundAnim }> = [
  { from: GROUND.sprinted, clip: GROUND_CLIPS.Stop_Sprint, anim: 'stopSprint', mirrored: 'stopSprintMirrored' },
  { from: GROUND.ran, clip: GROUND_CLIPS.Stop_Run, anim: 'stopRun', mirrored: 'stopRunMirrored' },
  { from: GROUND.stops, clip: GROUND_CLIPS.Stop_Walk, anim: 'stopWalk', mirrored: 'stopWalkMirrored' },
];

type Move =
  | { kind: 'start'; anim: GroundAnim; time: number; heading: number; covered: number; fastest: number }
  | { kind: 'stop'; anim: GroundAnim; time: number; clip: GroundClip };

/** The moment of a clip, s, at which it has `metres` covered (a start) or still to go (a stop). */
export function momentAt({ travel, duration }: GroundClip, metres: number): number {
  const rising = travel[travel.length - 1] > travel[0];
  const next = travel.findIndex((at) => (rising ? at >= metres : at <= metres));
  if (next === 0) return 0;
  if (next < 0) return duration;
  const share = (metres - travel[next - 1]) / (travel[next] - travel[next - 1]);
  return ((next - 1 + share) / (travel.length - 1)) * duration;
}

export class GroundMoves {
  private move: Move | null = null;
  private speedBefore = 0;

  constructor(private readonly figure: PlayerFigure) {}

  /**
   * Shows a start or a stop when one is due, and says so; otherwise the stride is the caller's. `ground` is null while
   * his legs are not his to walk with.
   */
  update(dt: number, ground: Ground | null): boolean {
    // Something else has taken him since the last frame: a blow, a wall, a jump.
    if (this.move && this.figure.showing !== this.move.anim) this.move = null;
    if (!ground) {
      this.move = null;
      this.speedBefore = 0;
      return false;
    }
    if (this.move?.kind === 'start') this.move = this.carryOn(dt, ground, this.move);
    else if (this.move) this.move = this.settle(dt, ground, this.move);
    else this.move = this.setOff(ground) ?? this.pullUp(ground, this.figure.character.stridePhase);
    this.speedBefore = ground.speed;
    if (!this.move) return false;
    this.figure.show(this.move.anim, this.move.time, GROUND.fade);
    return true;
  }

  private setOff({ free, moving, running, off, heading }: Ground): Move | null {
    if (!free || !moving || !running || off > GROUND.ahead || this.speedBefore > GROUND.standing) return null;
    return { kind: 'start', anim: 'startRun', time: 0, heading, covered: 0, fastest: 0 };
  }

  private carryOn(dt: number, ground: Ground, move: Extract<Move, { kind: 'start' }>): Move | null {
    const clip = GROUND_CLIPS.Start_Run;
    const { speed, free, moving, running, heading } = ground;
    if (!moving) return this.pullUp(ground, phaseAt(clip, move.time / clip.duration));
    const fastest = Math.max(move.fastest, speed);
    if (!free || !running || Math.abs(wrapAngle(heading - move.heading)) > GROUND.swerve || speed < fastest - GROUND.checked) return null;
    const covered = move.covered + speed * dt;
    if (covered >= clip.travel[clip.travel.length - 1]) {
      this.figure.character.stepFrom(clip.phase);
      return null;
    }
    return { ...move, covered, fastest, time: momentAt(clip, covered) };
  }

  /** Letting go of the keys on the move: the stop that brings down the foot he is about to bring down. */
  private pullUp({ speed, free, moving, brake }: Ground, phase: number): Move | null {
    const stop = STOPS.find(({ from }) => speed >= from);
    if (!free || moving || !stop || this.speedBefore < GROUND.stops) return null;
    const { clip } = stop;
    const time = momentAt(clip, speed ** 2 / (2 * brake));
    const next = clip.lands.find(([at]) => at * clip.duration > time)?.[1];
    // Past the left foot's landing (the first half of the stride) the right comes down next.
    const other = next !== undefined && next !== (phase < 0.5 ? 'r' : 'l');
    return { kind: 'stop', anim: other ? stop.mirrored : stop.anim, time, clip };
  }

  private settle(dt: number, { speed, free, moving, brake }: Ground, move: Extract<Move, { kind: 'stop' }>): Move | null {
    if (!free || moving) return null;
    const own = speed < GROUND.arrived ? move.time + dt : move.time;
    const time = Math.max(own, momentAt(move.clip, speed ** 2 / (2 * brake)));
    return time < move.clip.duration ? { ...move, time } : null;
  }
}

/** Where in the stride a clip has him at this share of it: by the foot it last brought down. */
function phaseAt({ lands }: GroundClip, share: number): number {
  const down = lands.filter(([at]) => at <= share).at(-1);
  return down?.[1] === 'r' ? 0.5 : 0;
}
