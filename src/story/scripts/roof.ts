// The safehouse roof the report is made on: where the three of them stand, and the two kinds of picture it is told in,
// one face close, or two men small against the city. Each lasts as long as what is said in it.
import { SIZE } from '../operator';
import type { Shot, Vec2 } from '../types';
import { facingToward, SEED, SPEAKER } from './shared';
import { talk } from './spoken';

export const ROOF_Y = 7;
export const ARMAN: Vec2 = [19, 33.9];
export const ELDER: Vec2 = [19.7, 35.3];
export const MASON: Vec2 = [21, 34.1];

export type Who = 'elder' | 'arman' | 'mason';
/** `after`: a silence before it, s. */
export type Words = readonly [text: string, after?: number];

/** Seconds of a face before it speaks and after it has been heard, and of one with nothing to say. */
const LEAD = 0.3;
const TAIL = 0.4;
const UNANSWERED = 2.5;

/** One of them, close, saying `words` to `other`: the lens keeps to one side of those two. */
function toward(other: Who, id: Who, words: readonly Words[], tail = TAIL): Shot {
  const said = talk(LEAD, words.map(([text, after]) => [SPEAKER[id], text, after] as const), tail);
  return {
    ...said, focus: id,
    camera: (op) => op.single(id, { size: SIZE.close, seconds: said.duration, with: other, without: id === 'mason' ? [] : ['mason'] }),
  };
}

/** Dayaram and Arman speaking to each other. */
export const elder = (...words: readonly Words[]): Shot => toward('arman', 'elder', words);
export const arman = (...words: readonly Words[]): Shot => toward('elder', 'arman', words);
/** Arman and the mason. */
export const mason = (...words: readonly Words[]): Shot => toward('arman', 'mason', words);
export const armanToMason = (...words: readonly Words[]): Shot => toward('mason', 'arman', words);

/** Arman’s face while he finds nothing to say. */
export const unanswered = (): Shot => toward('elder', 'arman', [], UNANSWERED - LEAD);

/**
 * Where the two of them stand small against the city, at eye height, on the side the close-ups are taken from. Set by
 * hand: the pole stands so near that a lens looking for its own place found another one with every breath they took.
 */
const ACROSS_THE_ROOF = { from: [22.25, 8.65, 32.95], closer: [22.05, 8.63, 33.07], look: [19.35, 8.36, 34.6], fov: 46 } as const;

/** The two of them. The operator is still told whom the picture shows, and keeps their side for what follows. */
export function together(from: number, words: readonly (readonly [who: Who, text: string, after?: number])[], tail = TAIL): Shot {
  const said = talk(from, words.map(([who, text, after]) => [SPEAKER[who], text, after] as const), tail);
  return {
    ...said,
    camera: (op) => {
      op.two('arman', 'elder', { size: SIZE.wide, seconds: said.duration });
      const { from: start, closer, look, fov } = ACROSS_THE_ROOF;
      return [{ t: 0, pos: start, look, fov }, { t: said.duration, pos: closer, look, fov }];
    },
  };
}

export const onTheRoof: Pick<Shot, 'fadeIn' | 'cast' | 'sounds'> = {
  fadeIn: 0.5,
  cast: [
    { id: 'arman', at: ARMAN, y: ROOF_Y, facing: facingToward(ARMAN, ELDER), look: 'elder', anims: [{ t: 0, anim: 'idle' }] },
    { id: 'elder', role: 'civilian', seed: SEED.elder, at: ELDER, y: ROOF_Y, facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  ],
  sounds: [{ t: 0, sound: 'world', gain: 0.6 }, { t: 0.6, sound: 'wings', gain: 0.7 }],
};

/** Both turned back to each other, the mason gone or never there. */
export const alone: Shot['cast'] = [
  { id: 'elder', facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  { id: 'arman', facing: facingToward(ARMAN, ELDER), look: 'elder' },
];
