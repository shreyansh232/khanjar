// What the captain's line, the report and the last page turn on, of what happens in other steps of the contract.
import type { ClerkTrail } from './clerkTrail';
import type { Double } from './double';
import type { WayIn } from './places';
import type { Portering } from './portering';

export interface ReportFacts {
  /** He came in by the gate on the clerk's pass. */
  readonly pass: boolean;
  /** He has Ghazanfar's letter. */
  readonly letter: boolean;
  /** The man at the desk was let go, or struck down. */
  readonly nathuMet: boolean;
  /** The man at the desk was struck down. */
  readonly nathuDead: boolean;
}

export interface Told {
  readonly trail: ClerkTrail;
  readonly portering: Portering;
  readonly double: Double;
  readonly wayIn: WayIn | null;
}

export const reportFacts = ({ trail, portering, double, wayIn }: Told): ReportFacts => ({
  pass: wayIn === 'gate' && portering.readAtGate, letter: trail.chase.letter, nathuMet: double.deskDone, nathuDead: double.nathuDead,
});
