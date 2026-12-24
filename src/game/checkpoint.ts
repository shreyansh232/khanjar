// Where a fallen man starts again: the last quiet moment worth keeping, with what he had done by then. Held in memory
// only (attempt.ts carries it over when the page has to be opened again); a new visit starts at the beginning.
import type { MissionState } from '../core/types';
import type { StepId } from './objectives';
import { GATE_FRONT, MAIDAN, type Place } from './places';
import type { Tally } from './record';

export interface Checkpoint {
  readonly step: StepId;
  /** Finishes the sentence "Go on from …". */
  readonly label: string;
  readonly at: Place;
  readonly yaw: number;
  readonly state: Extract<MissionState, 'stalk' | 'escape'>;
  /** The opportunities taken, in order, to be taken again. */
  readonly performed: readonly string[];
  readonly tally: Tally;
}

const LABELS: Partial<Record<StepId, string>> = {
  approach: 'the high roof', enter: 'the maidan', palace: 'inside the walls', strike: 'the palace', getOut: 'Mukund’s side', home: 'outside the walls',
};
export type Spot = Pick<Checkpoint, 'at' | 'yaw'>;

/**
 * The maidan is gone on from at one open spot facing the gate: taken wherever he happened to stand as he walked on to
 * it, the view could open behind a pier or a tree trunk. Elsewhere he goes on from where he stood.
 */
const FIXED: Partial<Record<StepId, Spot>> = {
  enter: { at: MAIDAN, yaw: Math.atan2(GATE_FRONT.x - MAIDAN.x, GATE_FRONT.z - MAIDAN.z) },
};
export const spotFor = (step: StepId, standing: Spot): Spot => FIXED[step] ?? standing;

/** Quiet for this long before a moment is worth keeping, s: nobody restarts into a fight. */
const QUIET_SECONDS = 2;

export class Checkpoints {
  private last: Checkpoint | null = null;
  private quietFor = 0;

  get latest(): Checkpoint | null { return this.last; }

  /** Keeps this moment if it is the first quiet one of a new step. `make` is only called then. */
  update(dt: number, step: StepId, quiet: boolean, make: (label: string) => Checkpoint): void {
    this.quietFor = quiet ? this.quietFor + dt : 0;
    const label = LABELS[step];
    if (!label || this.last?.step === step) return;
    // The way out is kept from its first moment: there is no quiet to wait for.
    if (step !== 'getOut' && this.quietFor < QUIET_SECONDS) return;
    this.last = make(label);
  }

  /** Goes on with one kept by an earlier page. */
  restore(checkpoint: Checkpoint): void {
    this.last = checkpoint;
  }

  reset(): void {
    this.last = null;
    this.quietFor = 0;
  }
}
