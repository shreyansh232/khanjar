// What is said while the blade is at the sherbet-seller's throat (step nine of the contract) and by the munshi when
// the man is struck down instead, and when each thing is seen. The lines are the lead's. Pure.
import { BETWEEN_SPEAKERS, readingSeconds } from '../core/reading';

export interface HoldLine {
  readonly who: string;
  readonly text: string;
  /** Silence before it, s. */
  readonly before: number;
  readonly seconds: number;
}

/** While Arman looks at the man's hands and understands, s. */
const SEES = 1.6;

const line = (who: string, text: string, before = BETWEEN_SPEAKERS): HoldLine => ({ who, text, before, seconds: readingSeconds(text) });

export const HOLD_TALK: readonly HoldLine[] = [
  line('Arman', 'Rai Mukund. Do you know my face?'),
  line('The man', 'No, huzoor. And I pray you do not know mine.'),
  line('Arman', 'You paid two men to kill my father.'),
  line('The man', 'I sell sherbet! Look at my hands. He is never without ink on his, everybody knows that!'),
  line('Arman', 'This is his coat.', SEES),
  line('Nathu', 'He gave it to me. Sit here, Nathu, turn the pages, and your girls will eat for a year. He did not say a man would come with a knife.'),
  line('Arman', 'Where is he?'),
  line('Nathu', 'In the great hall. He has had every lamp put out. … Huzoor, I have four daughters.'),
  line('Arman', 'Then go home to them.'),
];

export const STRUCK_TALK: readonly HoldLine[] = [
  line('The munshi', 'That was Nathu! He sold sherbet!'),
  line('The munshi', 'Rai-ji is in the great hall, in the dark. Please. I only write what I am told.'),
];

/** What the munshi calls out as Nathu falls: where the other sits only while he lives to be found there. */
export const struckTalk = (mukundLives: boolean): readonly HoldLine[] => (mukundLives ? STRUCK_TALK : STRUCK_TALK.slice(0, 1));

/** When the words of the `n`th line of `talk` begin, s. */
export function startOf(n: number, talk: readonly HoldLine[] = HOLD_TALK): number {
  return talk.slice(0, n).reduce((sum, l) => sum + l.before + l.seconds, 0) + talk[n].before;
}

/** The line on screen `time` seconds in; null in a silence and once all is said. */
export function saidAt(time: number, talk: readonly HoldLine[] = HOLD_TALK): HoldLine | null {
  return talk.find((l, n) => time >= startOf(n, talk) && time < startOf(n, talk) + l.seconds) ?? null;
}

export const lengthOf = (talk: readonly HoldLine[]): number => startOf(talk.length - 1, talk) + talk[talk.length - 1].seconds;

/** The moment the words `from` are reached in the `n`th line, read at an even pace. */
function reached(n: number, from: string): number {
  const { text, seconds } = HOLD_TALK[n];
  return startOf(n) + (seconds * text.indexOf(from)) / text.length;
}

/** What is seen, and when. */
export const MOMENTS = {
  /** He holds up his clean hands. */
  hands: reached(3, 'Look at my hands'),
  /** Arman looks at them. */
  looks: startOf(3) + HOLD_TALK[3].seconds,
  looksAway: startOf(5),
  /** The blade comes down a little. */
  eases: reached(7, 'Huzoor'),
  /** Arman's arm comes away, on his last word. */
  letsGo: startOf(8),
} as const;

/** `time` hurried on to the next line (in a silence, the one about to begin), or past the letting go. */
export function hurried(time: number): number {
  const next = HOLD_TALK.map((_, n) => startOf(n)).find((at) => at > time);
  return next ?? MOMENTS.letsGo;
}
