// Runs the overheard leads: who is near enough to hear, which line is being said, and what has been learned so far.
// Pure bookkeeping over data; the people themselves are placed by talkers.ts.
import type { Lead, LeadLine, Revealed } from './leads';

/** Near enough to make out the words, m; and how far above them still counts (a roof, a wall). */
const EARSHOT = 7.5;
const ABOVE = 9;
/** A line stays up this long, s: a little for the ear to settle and the rest by length. */
const LINE_SECONDS = { least: 1.6, perLetter: 0.045 };
const GAP_SECONDS = 0.45;
/** They start over after this long, s. */
const LOOP_SECONDS = 9;

export interface Listener {
  readonly at: { readonly x: number; readonly y: number; readonly z: number };
  /** Unhurried, unnoticed, and nobody fighting: people only talk around someone they have not looked at. */
  readonly unnoticed: boolean;
}

export interface Overheard {
  readonly lead: Lead;
  readonly line: LeadLine;
}

interface Talk { line: number; clock: number }

export class Eavesdrop {
  private readonly learned = new Set<Revealed>();
  /** What they gave away, by what it is about: more than the pigeon could see. */
  private readonly told = new Map<Revealed, Lead>();
  private readonly talks = new Map<string, Talk>();
  private current: Overheard | null = null;

  constructor(private readonly leads: readonly Lead[], private readonly still: (lead: Lead) => boolean = () => true) {}

  get hearing(): Overheard | null { return this.current; }
  get known(): ReadonlySet<Revealed> { return this.learned; }
  /** Conversations that have given away what they had to, by id. */
  get heard(): string[] { return [...this.told.values()].map((lead) => lead.id); }

  /** The talk that gave `what` away, once it has been overheard. */
  overheard(what: Revealed): Lead | undefined {
    return this.told.get(what);
  }

  /** Marks something as known without hearing it (the pigeon saw it). */
  reveal(what: Revealed): void {
    this.learned.add(what);
  }

  /** Takes these conversations as listened to. */
  recall(heard: readonly string[]): void {
    for (const lead of this.leads) if (heard.includes(lead.id)) this.hear(lead);
  }

  /** Moves the nearest conversation on by `dt`; returns the lead whose telling line has just been heard, or null. */
  update(dt: number, listener: Listener): Lead | null {
    const lead = listener.unnoticed ? this.nearest(listener.at) : null;
    if (!lead) {
      this.current = null;
      return null;
    }
    const talk = this.talks.get(lead.id) ?? { line: 0, clock: 0 };
    this.talks.set(lead.id, talk);
    talk.clock += dt;
    if (talk.line >= lead.lines.length) {
      this.current = null;
      if (talk.clock >= LOOP_SECONDS) Object.assign(talk, { line: 0, clock: 0 });
      return null;
    }
    const line = lead.lines[talk.line];
    const spoken = LINE_SECONDS.least + line.text.length * LINE_SECONDS.perLetter;
    this.current = talk.clock < spoken ? { lead, line } : null;
    if (talk.clock < spoken + GAP_SECONDS) return null;
    const news = talk.line === lead.tells && !this.told.has(lead.reveals);
    if (news) this.hear(lead);
    Object.assign(talk, { line: talk.line + 1, clock: 0 });
    return news ? lead : null;
  }

  reset(): void {
    this.learned.clear();
    this.told.clear();
    this.talks.clear();
    this.current = null;
  }

  private hear(lead: Lead): void {
    this.told.set(lead.reveals, lead);
    this.learned.add(lead.reveals);
  }

  private nearest(at: Listener['at']): Lead | null {
    let best: Lead | null = null;
    let reach = EARSHOT;
    for (const lead of this.leads) {
      if (!this.still(lead)) continue;
      const [x, z] = lead.speakers[0].at;
      const d = Math.hypot(at.x - x, at.z - z);
      if (d > reach || at.y > ABOVE) continue;
      best = lead;
      reach = d;
    }
    return best;
  }
}
