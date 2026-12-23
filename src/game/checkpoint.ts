// Where a fallen man starts again: the last quiet moment worth keeping, with what he had done by then. Held in memory
// only; a new visit starts at the beginning.
import type { MissionState } from '../core/types';
import type { StepId } from './objectives';
import type { Place } from './places';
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

  reset(): void {
    this.last = null;
    this.quietFor = 0;
  }
}
