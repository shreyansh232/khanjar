// How the contract was carried out: time, blood, how often he was seen, which way he came and went. Kept from the first
// step to the safehouse roof, for the last page. Pure.
import type { KillKind } from '../core/events';
import type { Optional } from './fortRules';
import type { ReportFacts } from './reportFacts';
import type { WayIn } from './places';

export interface Tally {
  readonly seconds: number;
  readonly guards: number;
  readonly bystanders: number;
  /** Times a guard was sure of him. */
  readonly seen: number;
  readonly deaths: number;
  readonly wayIn: WayIn | null;
  readonly wayOut: WayIn | null;
  readonly struck: KillKind | null;
  readonly leads: number;
}

const NOTHING: Tally = { seconds: 0, guards: 0, bystanders: 0, seen: 0, deaths: 0, wayIn: null, wayOut: null, struck: null, leads: 0 };
const WAYS: Record<WayIn, string> = {
  gate: 'the gate', drain: 'the drain', wall: 'the wall', postern: 'the postern', skylight: 'the skylight',
};

export class Ledgerbook {
  private tally: Tally = NOTHING;

  get now(): Tally { return this.tally; }
  reset(): void { this.tally = NOTHING; }
  /** Back to how things stood at a checkpoint; the time and the deaths are not given back. */
  restore(tally: Tally): void {
    this.tally = { ...tally, seconds: this.tally.seconds, deaths: this.tally.deaths };
  }
  pass(dt: number): void { this.add({ seconds: this.tally.seconds + dt }); }
  seen(): void { this.add({ seen: this.tally.seen + 1 }); }
  died(): void { this.add({ deaths: this.tally.deaths + 1 }); }
  overheard(): void { this.add({ leads: this.tally.leads + 1 }); }
  enteredBy(way: WayIn): void { if (!this.tally.wayIn) this.add({ wayIn: way }); }
  leftBy(way: WayIn): void { this.add({ wayOut: way }); }
  killed(victim: 'guard' | 'civilian' | 'target', how: KillKind): void {
    if (victim === 'target') this.add({ struck: how });
    else if (victim === 'guard') this.add({ guards: this.tally.guards + 1 });
    else this.add({ bystanders: this.tally.bystanders + 1 });
  }

  private add(change: Partial<Tally>): void {
    this.tally = { ...this.tally, ...change };
  }
}

export interface Row { readonly label: string; readonly value: string }

/** The last page's lines, best news first. */
export function rows(t: Tally, { nathuDead }: Pick<ReportFacts, 'nathuDead'>): Row[] {
  const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  return [
    { label: 'Seen', value: t.seen === 0 ? 'never' : times(t.seen) },
    { label: 'Guards killed', value: t.guards === 0 ? 'none' : String(t.guards) },
    ...(t.bystanders > 0 ? [{ label: 'Bystanders killed', value: String(t.bystanders) }] : []),
    ...(nathuDead ? [{ label: 'Nathu, who sold sherbet', value: 'dead' }] : []),
    ...(t.wayIn ? [{ label: 'In by', value: WAYS[t.wayIn] }] : []),
    ...(t.wayOut ? [{ label: 'Out by', value: WAYS[t.wayOut] }] : []),
    { label: 'Leads overheard', value: `${t.leads} of 4` },
    ...(t.deaths > 0 ? [{ label: 'Fell', value: times(t.deaths) }] : []),
    { label: 'Time', value: clock(t.seconds) },
  ];
}

const FALLEN = 'The qiladar’s men leave you in the dust. By morning someone will write that a Rajput did it.';

/** The last page's own words: who has the book now, and who has seen his face. */
export function closing(complete: boolean, { seen }: Tally, brought: ReadonlySet<Optional>): string {
  if (!complete) return FALLEN;
  const left = 'Tonight Ghazanfar, naib-kotwal of Agra, reads the book you left, and finds his own name in it.';
  const next = brought.has('ledger')
    ? 'Rai Mukund is dead, and you have his book. The next name in it is Ghazanfar, naib-kotwal of Agra: two hundred rupees, for a lie.'
    : `Rai Mukund is dead. ${left}${brought.has('page') ? ' He does not know that you have it too, in the clerk’s hand.' : ''}`;
  return seen > 0 ? `${next} By morning the watch will have your face.` : next;
}

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

