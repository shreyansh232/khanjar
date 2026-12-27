// The word at the inner gate: who is challenged, how long he is waited for, and when he is let by. A calm man who has
// heard the word gets the challenge and his moment to answer it; one who runs, draws or keeps silent is a stranger. Pure.
import { lineAt, type SceneLine, timed } from './sceneLines';

/**
 * From the man at the gate, m: he challenges; the talk is broken off; a man refused is forgotten. Patience, s. All of it
 * well short of the magazine's door: a porter putting his load down there is not being asked anything.
 */
export const WORD = { hail: 6, breakOff: 5, patience: 12, forget: 9 } as const;

/** What the guard calls out as he steps into the gateway. The lines are the story's. */
export const CHALLENGE = timed(0, [{ who: 'Guard', text: 'Nobody passes here without the word.' }]);
/** The answer, once given; `near`, the view comes in to the two faces. */
export const WORD_TALK = timed<SceneLine & { readonly near?: true }>(0, [
  { who: 'Arman', text: 'Marble.' },
  { who: 'Guard', text: 'And what does Rai-ji want with you at this hour?' },
  { who: 'Arman', text: 'He did not say. I did not ask.', near: true },
  { who: 'Guard', text: 'Clever man. The ones who ask do not come out again. Go on.', near: true },
]);
/** He is let by a moment into the last line, s. */
export const LET_BY = WORD_TALK.at(-1)!.at + 1;
const NEARS = WORD_TALK.find((l) => l.near)!.at;

export type WordPhase = 'none' | 'hailed' | 'saying' | 'passed';

export interface Approach {
  /** He has heard the word. */
  readonly known: boolean;
  /** On foot, not running, nobody fighting. */
  readonly calm: boolean;
  /** From the man at the gate, m. */
  readonly away: number;
  /** On the ground on the near side of the gate. */
  readonly before: boolean;
  /** The man at the gate can see him. */
  readonly seen: boolean;
}

export class WordAtGate {
  phase: WordPhase = 'none';
  private refused = false;
  private clock = 0;
  /** He walked off in the middle of the talk: he is asked again only once he comes back nearer than that. */
  private leftOff = false;

  update(dt: number, { known, calm, away, before, seen }: Approach): void {
    this.clock += dt;
    if (this.refused) {
      this.refused = away <= WORD.forget;
      return;
    }
    // The man at the gate is called away, or falls: whatever he had begun is over.
    if (!known && this.asking) this.enter('none');
    else if (this.phase === 'none') {
      if (known && calm && before && seen && away <= (this.leftOff ? WORD.breakOff : WORD.hail)) this.enter('hailed');
    } else if (this.phase === 'hailed') {
      if (!calm || this.clock > WORD.patience) this.refuse();
      else if (away > WORD.hail + 2) this.enter('none');
    } else if (this.phase === 'saying') {
      if (!calm) this.refuse();
      else if (away > WORD.breakOff) this.leave();
      else if (this.clock >= LET_BY) this.phase = 'passed';
    } else if (!calm && away < WORD.forget) {
      this.refuse();
    }
  }

  /** He is being asked, or is answering. */
  get asking(): boolean { return this.phase === 'hailed' || this.phase === 'saying'; }

  /** E: "Marble." */
  give(): void {
    if (this.phase === 'hailed') this.enter('saying');
  }

  /** Those at this gate take no notice of him: he knows the word, walks up to give it, or has been let by. */
  waits({ known, calm, before }: Approach): boolean {
    return !this.refused && known && calm && (before || this.phase !== 'none');
  }

  get line(): { readonly who: string; readonly text: string } | null {
    if (this.phase === 'none') return null;
    return lineAt(this.phase === 'hailed' ? CHALLENGE : WORD_TALK, this.clock);
  }

  /** The answer's view comes in to the faces from here. */
  get near(): boolean {
    return this.phase === 'saying' && this.clock >= NEARS;
  }

  /** The challenge is just made: his hand is out. */
  get halting(): boolean {
    return this.phase === 'hailed' && this.clock < CHALLENGE[0].until;
  }

  reset(): void {
    this.phase = 'none';
    this.refused = this.leftOff = false;
    this.clock = 0;
  }

  private enter(phase: WordPhase): void {
    this.phase = phase;
    this.clock = 0;
    this.leftOff = false;
  }

  private leave(): void {
    this.enter('none');
    this.leftOff = true;
  }

  private refuse(): void {
    this.refused = true;
    this.enter('none');
  }
}
