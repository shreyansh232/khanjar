// Setting off, pulling up and doubling back: captured starts and stops, laid over a body that code drives. A clip is
// shown by the ground he has covered or still has to go, so his feet stay where he puts them, and any other key breaks
// it off.
import { GROUND_CLIPS, type GroundClip } from '../characters/motion/groundClips';
import type { GroundAnim } from '../core/types';
import { wrapAngle } from './locomotion';
import type { PlayerFigure } from './figure';

export const GROUND = {
  /** Slower than this he stands, and a run may set off from it, m/s. */
  standing: 0.6,
  /** A start whose line the keys leave by this much is broken off, rad. */
  swerve: 0.45,
  /** A start is over for a man who loses this much speed in it (he ran into something), m/s, */
  checked: 1,
  /** or who does not get anywhere, slower than this (m/s) for this long (s): he pushes against a wall. */
  blocked: 0.05,
  gives: 0.1,
  /** counted only once he faces within this of the way he sets off, rad: until then he is still coming round. */
  ahead: 0.7,
  /** Letting go faster than this is a stop worth showing; faster than `ran` a run's, than `sprinted` a sprint's, m/s. */
  stops: 1,
  ran: 2.6,
  sprinted: 5.4,
  /** Come down to this he has arrived, and the clip settles him in its own time, m/s. */
  arrived: 0.2,
  /** Doubling back at a run he is shown the hard stop from this far before its end (m), no further than to here, */
  plant: { from: 1.2, to: 0.45 },
  /** and, once less than this far from round (rad), drives off with the start, joined this far into it (m). */
  halfRound: 1.6,
  pushOff: 0.3,
  /** Seconds a start and a stop blend in over. */
  fade: 0.12,
} as const;

/** What the keys ask of his legs this frame, and what the body does about it. */
export interface Ground {
  /** Ground speed after this frame's step, m/s. */
  speed: number;
  moving: boolean;
  running: boolean;
  /** Which way he faces, and how far off it the keys ask him to go (to his left is positive), rad. */
  heading: number;
  off: number;
  /** He is braking to double back the way he came. */
  planting: boolean;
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

type Stop = { anim: GroundAnim; time: number; clip: GroundClip };
type Start = { kind: 'start'; anim: GroundAnim; time: number; line: number; covered: number; fastest: number; stuck: number };
/** Doubling back: a stop's clip, run through by the ground he covers, `left` m of it to go. */
type Plant = Stop & { kind: 'plant'; left: number };
type Move = Start | (Stop & { kind: 'stop' }) | Plant;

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
    this.move = this.move ? this.follow(dt, ground, this.move) : this.begin(ground);
    this.speedBefore = ground.speed;
    if (!this.move) return false;
    this.figure.show(this.move.anim, this.move.time, GROUND.fade);
    return true;
  }

  private begin(ground: Ground): Move | null {
    const phase = this.figure.character.stridePhase;
    return this.plant(ground, phase) ?? this.setOff(ground) ?? this.pullUp(ground, phase);
  }

  private follow(dt: number, ground: Ground, move: Move): Move | null {
    if (move.kind === 'start') return this.carryOn(dt, ground, move);
    return move.kind === 'plant' ? this.pivot(dt, ground, move) : this.settle(dt, ground, move);
  }

  private setOff({ speed, free, moving, running, off, heading }: Ground): Move | null {
    if (!free || !moving || !running || speed < GROUND.blocked || this.speedBefore > GROUND.standing) return null;
    return { kind: 'start', anim: 'startRun', time: 0, line: heading + off, covered: 0, fastest: 0, stuck: 0 };
  }

  private carryOn(dt: number, ground: Ground, move: Start): Move | null {
    const clip = GROUND_CLIPS.Start_Run;
    const { speed, free, moving, running, heading, off } = ground;
    if (!moving) return this.pullUp(ground, phaseAt(clip, move.time / clip.duration));
    // Coming round, he is slowed on purpose.
    const fastest = Math.abs(off) > GROUND.ahead ? 0 : Math.max(move.fastest, speed);
    const stuck = speed < GROUND.blocked ? move.stuck + dt : 0;
    if (!free || !running || stuck > GROUND.gives || Math.abs(wrapAngle(heading + off - move.line)) > GROUND.swerve
      || speed < fastest - GROUND.checked) return null;
    const covered = move.covered + speed * dt;
    if (covered >= clip.travel[clip.travel.length - 1]) {
      this.figure.character.stepFrom(clip.phase);
      return null;
    }
    return { ...move, covered, fastest, stuck, time: momentAt(clip, covered) };
  }

  /** Letting go of the keys on the move. */
  private pullUp({ speed, free, moving, brake }: Ground, phase: number): Move | null {
    const stop = STOPS.find(({ from }) => speed >= from);
    if (!free || moving || !stop || this.speedBefore < GROUND.stops) return null;
    return { kind: 'stop', ...footed(stop, momentAt(stop.clip, speed ** 2 / (2 * brake)), phase) };
  }

  /** The keys turned back at a run: he sits into the hardest of the stops to take the speed off. */
  private plant({ free, planting }: Ground, phase: number): Move | null {
    if (!free || !planting) return null;
    const [hardest] = STOPS;
    const left = GROUND.plant.from;
    return { kind: 'plant', left, ...footed(hardest, momentAt(hardest.clip, left), phase) };
  }

  private pivot(dt: number, { speed, free, moving, running, heading, off }: Ground, move: Plant): Move | null {
    if (!free) return null;
    // Let go half way round, he finishes the stop he is in.
    if (!moving) return { ...move, kind: 'stop' };
    if (Math.abs(off) > GROUND.halfRound) {
      const left = Math.max(GROUND.plant.to, move.left - speed * dt);
      return { ...move, left, time: momentAt(move.clip, left) };
    }
    if (!running) return null;
    const time = momentAt(GROUND_CLIPS.Start_Run, GROUND.pushOff);
    return { kind: 'start', anim: 'startRun', time, line: heading + off, covered: GROUND.pushOff, fastest: 0, stuck: 0 };
  }

  private settle(dt: number, { speed, free, moving, brake }: Ground, move: Stop & { kind: 'stop' }): Move | null {
    if (!free || moving) return null;
    const own = speed < GROUND.arrived ? move.time + dt : move.time;
    const time = Math.max(own, momentAt(move.clip, speed ** 2 / (2 * brake)));
    return time < move.clip.duration ? { ...move, time } : null;
  }
}

/** A stop at this moment, mirrored if that is what brings down the foot he is about to bring down. */
function footed({ clip, anim, mirrored }: (typeof STOPS)[number], time: number, phase: number): Stop {
  const next = clip.lands.find(([at]) => at * clip.duration > time)?.[1];
  // Past the left foot's landing (the first half of the stride) the right comes down next.
  const other = next !== undefined && next !== (phase < 0.5 ? 'r' : 'l');
  return { clip, time, anim: other ? mirrored : anim };
}

/** Where in the stride a clip has him at this share of it: by the foot it last brought down. */
function phaseAt({ lands }: GroundClip, share: number): number {
  const down = lands.filter(([at]) => at <= share).at(-1);
  return down?.[1] === 'r' ? 0.5 : 0;
}
