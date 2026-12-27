// Rai Mukund's last words, and how they are cut: whoever speaks has the picture, and both men are in the first and the
// last of it. The lines are the lead's. Pure.
import { BETWEEN_SPEAKERS, readingSeconds } from '../../core/reading';

type Who = 'mark' | 'arman';
/** Who says what; `before`, a silence of its own that is not just the change of speaker. */
type Said = readonly [who: Who, text: string, before?: number];

/** He has seen Arman. */
const SEEN: readonly Said[] = [
  ['mark', 'The book is here, on my knee. Take it. Take it and go.'],
  ['arman', 'I did not come for the book.'],
  ['mark', '… Jafar’s boy. You have his hands.'],
  ['arman', 'You ate at our table. And you had him killed in the street.'],
  ['mark', 'Two men, fifty rupees each. The worst bargain of my life. He was my friend.'],
  ['arman', 'Then why?'],
  ['mark', 'The Emperor is dying. Four princes will burn this country to own it, and somebody will sell them the fire. I chose to sell, and not to burn.'],
  ['arman', 'Who else?'],
  ['mark', 'Ghazanfar. He wrote a dagger into the report before the body was cold. Two hundred, for that. A lie costs more than a knife.'],
  ['arman', 'My father would have stopped you all.'],
  ['mark', 'Stopped us? … Oh, child. You have not read the book.'],
];

/** He never saw who it was, and takes Arman for his clerk. */
const UNSEEN: readonly Said[] = [
  ['mark', 'Munshi-ji? … Is that you? No lamp. Only write.'],
  ['mark', 'Two men, fifty rupees each. Ghazanfar, two hundred, for the lie about the dagger.'],
  ['arman', 'Look at me.'],
  ['mark', 'Jafar Beg. He was my friend. Write that too. It has no price.'],
  ['arman', 'I am his son. Look at me!'],
  ['mark', 'His son …? Then do not let him read the book.'],
  ['mark', 'Let the boy keep his father.', 1],
];

/** The cut hides Arman kneeling: the first words wait for it, s. */
const KNEELS = 0.9;
/** After the last word, nothing for this long, and then the dark, s. */
const SILENCE = 1;
export const FADE = 0.4;

export interface Spoken {
  /** Who is in the picture. */
  readonly on: Who | 'both';
  readonly who: Who;
  readonly text: string;
  /** The line's place in its shot, s. */
  readonly at: number;
  readonly until: number;
  readonly duration: number;
}

/** The shots the talk is cut into, one to a line. */
export function lastWords(unseen: boolean): readonly Spoken[] {
  const talk = unseen ? UNSEEN : SEEN;
  return talk.map(([who, text, pause], i) => {
    const [first, last] = [i === 0, i === talk.length - 1];
    const at = first ? KNEELS : (pause ?? BETWEEN_SPEAKERS);
    const until = at + readingSeconds(text);
    return { on: first || last ? 'both' : who, who, text, at, until, duration: last ? until + SILENCE + FADE : until };
  });
}
