// What the captain's line, the report and the last page turn on, of what happens in other steps of the contract.
import type { ClerkTrail } from './clerkTrail';

export interface ReportFacts {
  /** He came in by the gate on the clerk's pass. */
  readonly pass: boolean;
  /** He has Ghazanfar's letter. */
  readonly letter: boolean;
  /** The man at the desk was struck down. */
  readonly nathuDead: boolean;
}

export const reportFacts = (trail: ClerkTrail): ReportFacts => ({
  pass: false, // step six, the gate, sets this
  letter: trail.chase.letter,
  nathuDead: false, // step nine, the man at the desk, sets this
});
