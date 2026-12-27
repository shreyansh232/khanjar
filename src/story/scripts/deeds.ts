// What was done on the way that people still talk about on the last page. Pure: the ending and the last screen read it.
import type { Optional } from '../../game/fortRules';
import type { WayIn } from '../../game/places';
import type { ReportFacts } from '../../game/reportFacts';

export interface Deeds extends ReportFacts {
  /** The man at the desk was let go or struck down: only then is he asked after. */
  readonly nathuMet: boolean;
  /** Rai Mukund was struck from above. */
  readonly fromAbove: boolean;
  /** Which way Arman got in, if he got in on foot. */
  readonly wayIn: WayIn | null;
  readonly pigeon: boolean;
  readonly keyLifted: boolean;
  readonly backDoor: boolean;
  readonly freed: boolean;
  readonly book: boolean;
  /** He has seen the saltpetre under the marble. */
  readonly sacks: boolean;
  /** He has the clerk's word on paper. */
  readonly page: boolean;
  /** People killed who were neither guards nor the mark. */
  readonly bystanders: number;
  /** Times a guard was sure of him, in or out. */
  readonly timesSeen: number;
}

/** What the mission kept count of. */
export interface Kept {
  readonly overlooked: boolean;
  readonly deeds: ReadonlySet<Optional>;
  readonly record: { readonly wayIn: WayIn | null; readonly bystanders: number; readonly seen: number };
}

export const deedsOf = ({ overlooked, deeds, record }: Kept, fromAbove: boolean, facts: ReportFacts & Pick<Deeds, 'nathuMet'>): Deeds => ({
  ...facts, fromAbove, wayIn: record.wayIn, pigeon: overlooked, keyLifted: deeds.has('key'), backDoor: deeds.has('backDoor'),
  freed: deeds.has('cells'), book: deeds.has('ledger'), sacks: deeds.has('sacks'), page: deeds.has('page'), bystanders: record.bystanders, timesSeen: record.seen,
});

/** What the bazaar says about the evening. */
export type Rumour = 'sky' | 'key' | 'backDoor' | 'silence' | 'drum';

/** The most telling thing about how it was done. */
export function rumour(how: Pick<Deeds, 'fromAbove' | 'keyLifted' | 'backDoor' | 'timesSeen'>): Rumour {
  if (how.fromAbove) return 'sky';
  if (how.keyLifted) return 'key';
  if (how.backDoor) return 'backDoor';
  return how.timesSeen === 0 ? 'silence' : 'drum';
}
