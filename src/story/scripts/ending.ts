// The report (~45 s), on the safehouse roof. Dayaram has heard one thing about the evening, whichever way it went. Then
// the book: Jafar Beg's seal was not stolen to be put on those pages, because it is on them while he lived and stops
// when he died. Arman reads that off the pages himself, or is told it, if he came home without the book.
import { SIZE } from '../operator';
import type { Scene, Shot, Vec2 } from '../types';
import { facingToward, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const ROOF_Y = 7;
const ARMAN: Vec2 = [19, 33.9];
const ELDER: Vec2 = [19.7, 35.3];

/** What the bazaar already says about the evening. */
export type Rumour = 'sky' | 'prisoners' | 'silence' | 'drum';
const RUMOURS: Record<Rumour, readonly [elder: string, arman: string]> = {
  sky: ['They are saying the sky fell on him.', 'There was a hole in it.'],
  prisoners: ['Three men walked out of the qila tonight. Nobody can say how.', 'The door was only locked.'],
  silence: ['I listened for the drum until dark. I thought you had not gone in.', 'Nobody saw me.'],
  drum: ['We heard the drum from here.', 'So did he.'],
};

/** The most telling thing about how it was done. */
export function rumour(how: { fromAbove: boolean; freed: boolean; timesSeen: number }): Rumour {
  if (how.fromAbove) return 'sky';
  if (how.freed) return 'prisoners';
  return how.timesSeen === 0 ? 'silence' : 'drum';
}

type Who = 'elder' | 'arman';
/** One of them, close, saying `lines` ([second, text]). */
const face = (id: Who, duration: number, ...lines: readonly (readonly [at: number, text: string])[]): Shot => ({
  duration, focus: id,
  camera: (op) => op.single(id, { size: SIZE.close, seconds: duration, with: id === 'elder' ? 'arman' : 'elder' }),
  lines: lines.map(([at, text]) => ({ at, speaker: SPEAKER[id], text })),
});

const meet = (heard: Rumour): Shot => ({
  duration: 6,
  fadeIn: 0.5,
  cast: [
    { id: 'arman', at: ARMAN, y: ROOF_Y, facing: facingToward(ARMAN, ELDER), look: 'elder', anims: [{ t: 0, anim: 'idle' }] },
    { id: 'elder', role: 'civilian', seed: SEED.elder, at: ELDER, y: ROOF_Y, facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  ],
  camera: (op) => op.two('arman', 'elder', { size: SIZE.wide, seconds: 6 }),
  sounds: [{ t: 0, sound: 'world', gain: 0.6 }, { t: 0.6, sound: 'wings', gain: 0.7 }],
  lines: [
    { at: 0.8, speaker: SPEAKER.elder, text: RUMOURS[heard][0] },
    { at: 4.1, speaker: SPEAKER.arman, text: RUMOURS[heard][1] },
  ],
});

/** Three months of the book. The seal is on two of them. */
const pages: Shot = {
  duration: 10.4,
  camera: [{ t: 0, pos: [20.4, 8.6, 29.8], look: [20.8, 8.3, 34], fov: 48 }],
  sheets: [{ at: 0, name: 'shawwal', sealed: -1 }, { at: 3.4, name: 'zulqada', sealed: -1 }, { at: 6.4, name: 'zulhijja' }],
  sounds: [{ t: 0, sound: 'page' }, { t: 3.4, sound: 'page' }, { t: 6.4, sound: 'page' }, { t: 7.2, sound: 'music:seal' }],
  lines: [
    { at: 0.5, speaker: SPEAKER.arman, text: 'But here it is in Shawwal. He was alive in Shawwal.' },
    { at: 3.8, speaker: SPEAKER.arman, text: 'And the month after.' },
    { at: 7.4, speaker: SPEAKER.arman, text: 'And here he is dead, and it stops.' },
  ],
};

const withBook = (): Shot[] => [
  face('elder', 2, [0.4, 'The book.']),
  face('arman', 2.4, [0.6, 'I read it.']),
  face('elder', 3.2, [0.4, 'A courier does not read what he carries.']),
  face('arman', 5.2, [0.5, 'They took his seal from his body. I thought they wanted it for their papers.']),
  pages,
];

const withoutBook = (): Shot[] => [
  face('elder', 2, [0.4, 'The book.']),
  face('arman', 2.6, [0.6, 'I left it.']),
  face('elder', 5.6, [0.4, 'Then Ghazanfar is reading it tonight.'], [3, 'I can tell you what he will find.']),
  face('arman', 2.8, [0.4, 'A courier never reads.']),
  {
    ...face('elder', 5.4, [1, 'Your father’s seal. On every page, until the week he died.']),
    sounds: [{ t: 1, sound: 'music:seal' }],
  },
];

const heAsked = (): Shot[] => [
  face('elder', 5.2, [1.2, 'He came to me that week. He asked how a man takes back his name.']),
  face('arman', 2.6, [0.6, 'What did you tell him?']),
  face('elder', 2.4, [0.8, 'To wait.']),
  face('arman', 6, [0.8, 'He asked me too.'], [3.2, 'I said he should not have sealed it.']),
];

/** From behind them, over the roofs to the qila, as the light goes. */
const last = (withIt: boolean): Shot => ({
  duration: 6.2,
  fadeOut: 1.2,
  camera: [
    { t: 0, pos: [24.6, 8.6, 32.5], look: [-20, 7.9, 28.6], fov: 40 },
    { t: 6.2, pos: [25.4, 8.9, 32.5], look: [-20, 8.3, 28.6], fov: 40 },
  ],
  lines: [
    { at: 0.6, speaker: SPEAKER.elder, text: withIt ? 'What will you do with it?' : 'And now?' },
    { at: 2.8, speaker: SPEAKER.arman, text: withIt ? 'Read the rest.' : 'Now I want the book.' },
  ],
});

export function ending(refs: StoryRefs): Scene {
  return {
    id: 'ending',
    shots: [meet(refs.rumour), ...(refs.ledger ? withBook() : withoutBook()), ...heAsked(), last(refs.ledger)],
    finish: refs.restorePlayer,
  };
}
