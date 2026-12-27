// Where a fallen man starts again: the last quiet moment worth keeping, with what he had done by then. Held in memory
// only; a new visit starts at the beginning.
import type { MissionState } from '../core/types';
import type { CaptainState } from './captain';
import { CHASE_FROM, COURT_DOOR } from './clerkRoad';
import type { TrailState } from './clerkTrail';
import type { DoubleState } from './double';
import type { StepId } from './objectives';
import type { PorteringState } from './portering';
import { GATE_FRONT, MAIDAN, type Place } from './places';
import type { Tally } from './record';

export interface Checkpoint extends DoubleState {
  readonly step: StepId;
  /** Finishes the sentence "Go on from …". */
  readonly label: string;
  readonly at: Place;
  readonly yaw: number;
  readonly state: Extract<MissionState, 'stalk' | 'escape'>;
  /** The opportunities taken, in order, to be taken again. */
  readonly performed: readonly string[];
  readonly tally: Tally;
  /** Where the business of the clerk stood. */
  readonly trail: TrailState;
  /** Where the sacks lay, and whether one was on his shoulder. */
  readonly load: PorteringState;
  /** Whether he had heard the word for the inner gate. */
  readonly word: boolean;
  /** Whether the captain of the gate lived, and where he was. */
  readonly captain: CaptainState;
}

const LABELS: Partial<Record<StepId, string>> = {
  clerk: 'the high roof', follow: 'the sarai gate', courtyard: 'the courtyard door', chase: 'the runner’s cry', approach: 'the stolen pass', enter: 'the maidan', cart: 'inside the walls', palace: 'the magazine', strike: 'the palace', hall: 'the man at the desk', getOut: 'Mukund’s side', home: 'outside the walls',
};
export type Spot = Pick<Checkpoint, 'at' | 'yaw'>;

/**
 * The maidan is gone on from at one open spot facing the gate: taken wherever he happened to stand as he walked on to
 * it, the view could open behind a pier or a tree trunk. In the courtyard Kesho may be looking at where he stood, so he
 * goes on from outside its door, and a chase from the middle of the yard, facing the runner. After the man at the desk
 * he goes on from inside the daftar, wherever the talk was broken off. Elsewhere he goes on from where he stood.
 */
const FIXED: Partial<Record<StepId, Spot>> = {
  courtyard: COURT_DOOR,
  chase: CHASE_FROM,
  hall: { at: { x: -154, y: 0, z: 17 }, yaw: Math.PI / 2 },
  enter: { at: MAIDAN, yaw: Math.atan2(GATE_FRONT.x - MAIDAN.x, GATE_FRONT.z - MAIDAN.z) },
  // On the road home, out of the sentry's sight, however he came out.
  home: { at: { x: -44, y: 0, z: 0 }, yaw: Math.PI / 2 },
};
/** The way out, the road home, a chase and the word of where he sits are kept from their first moment: there is no quiet to wait for. */
const AT_ONCE: ReadonlySet<StepId> = new Set(['getOut', 'home', 'chase', 'hall']);
export const spotFor = (step: StepId, standing: Spot): Spot => FIXED[step] ?? standing;

/** Quiet for this long before a moment is worth keeping, s: nobody restarts into a fight. */
const QUIET_SECONDS = 2;

/** A place worth keeping within a step: past a new `count`, gone on from under this `label`. */
export interface Stop { readonly count: number; readonly label: string }

export class Checkpoints {
  private last: Checkpoint | null = null;
  private lastMark = 0;
  private quietFor = 0;

  get latest(): Checkpoint | null { return this.last; }

  /**
   * Keeps this moment if it is the first quiet one of a new step, or past a new stop within it (the stops of a man
   * being followed, a load taken up). `make` is only called then.
   */
  update(dt: number, step: StepId, quiet: boolean, make: (label: string) => Checkpoint, stop?: Stop): void {
    this.quietFor = quiet ? this.quietFor + dt : 0;
    const mark = stop?.count ?? 0;
    const label = mark > 0 ? stop!.label : LABELS[step];
    if (!label || (this.last?.step === step && mark <= this.lastMark)) return;
    // Back over the wall gives up nothing: once out he is gone on from outside.
    if (step === 'getOut' && this.last?.step === 'home') return;
    if (!AT_ONCE.has(step) && this.quietFor < QUIET_SECONDS) return;
    this.last = make(label);
    this.lastMark = mark;
  }

  reset(): void {
    this.last = null;
    this.quietFor = 0;
  }
}
