// The report, on the safehouse roof: 45 to 85 s, by what was done on the way. Dayaram has the pigeon back, and heard one
// thing about the evening, whichever way it went. If Arman opened the cells, one of those he let out has walked here to
// say what was under the marble; if he has seen it himself, he knows. If others died, he is asked who sent him their names. Then the book: Jafar Beg's seal
// was not stolen to be put on those pages, because it is on them while he lived and stops when he died. Arman reads that
// off the pages himself, or is told it, if he came home without the book; the clerk's word on paper is worth something,
// but not that.
import { makePigeon } from '../../game/pigeon';
import type { WayIn } from '../../game/places';
import { SIZE } from '../operator';
import type { Scene, Shot, ShotSource, Vec2 } from '../types';
import { rumour, type Deeds, type Rumour } from './deeds';
import { facingToward, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const ROOF_Y = 7;
const ARMAN: Vec2 = [19, 33.9];
const ELDER: Vec2 = [19.7, 35.3];
const MASON: Vec2 = [21, 34.1];
/** Toward the qila, over the parapet. */
const QILA: Vec2 = [-110, 0];

/** The bird went over what he had to go through. */
const SHE_DID_NOT: Record<WayIn, string> = {
  gate: 'She did not have to walk.', drain: 'She did not have to crawl.', wall: 'She did not have to climb.',
  postern: 'She did not have to find the key.', skylight: 'She did not have to climb.',
};
const RUMOURS: Record<Rumour, readonly [elder: string, arman: string]> = {
  sky: ['They are saying the sky fell on him.', 'There was a hole in it.'],
  key: ['The qila has lost a key.', 'I have not.'],
  backDoor: ['They swear nobody passed the front of his counting-room.', 'It has a back.'],
  silence: ['They beat that drum for an hour, and could not say for whom.', 'Nobody saw me.'],
  drum: ['That drum was for you.', 'They saw my face.'],
};

type Who = 'elder' | 'arman' | 'mason';
type Line = readonly [at: number, text: string];
/** One of them, close, saying `lines` to `other`: the lens keeps to one side of those two. */
const toward = (other: Who, id: Who, duration: number, lines: readonly Line[]): Shot => ({
  duration, focus: id,
  camera: (op) => op.single(id, { size: SIZE.close, seconds: duration, with: other, without: id === 'mason' ? [] : ['mason'] }),
  lines: lines.map(([at, text]) => ({ at, speaker: SPEAKER[id], text })),
});
/** Dayaram and Arman speaking to each other. */
const face = (id: 'elder' | 'arman', duration: number, ...lines: readonly Line[]): Shot => toward(id === 'elder' ? 'arman' : 'elder', id, duration, lines);
/** Arman and the mason. */
const asked = (id: 'mason' | 'arman', duration: number, ...lines: readonly Line[]): Shot => toward(id === 'mason' ? 'arman' : 'mason', id, duration, lines);
/**
 * Where the two of them stand small against the city, at eye height, on the side the close-ups are taken from. Set by
 * hand: the pole stands so near that a lens looking for its own place found another one with every breath they took.
 */
const ACROSS_THE_ROOF = { from: [22.25, 8.65, 32.95], closer: [22.05, 8.63, 33.07], look: [19.35, 8.36, 34.6], fov: 46 } as const;
/** The two of them. The operator is still told whom the picture shows, and keeps their side for what follows. */
const together = (duration: number, ...lines: readonly (readonly [at: number, who: Who, text: string])[]): Shot => ({
  duration,
  camera: (op) => {
    op.two('arman', 'elder', { size: SIZE.wide, seconds: duration });
    const { from, closer, look, fov } = ACROSS_THE_ROOF;
    return [{ t: 0, pos: from, look, fov }, { t: duration, pos: closer, look, fov }];
  },
  lines: lines.map(([at, who, text]) => ({ at, speaker: SPEAKER[who], text })),
});

const onTheRoof: Pick<Shot, 'fadeIn' | 'cast' | 'sounds'> = {
  fadeIn: 0.5,
  cast: [
    { id: 'arman', at: ARMAN, y: ROOF_Y, facing: facingToward(ARMAN, ELDER), look: 'elder', anims: [{ t: 0, anim: 'idle' }] },
    { id: 'elder', role: 'civilian', seed: SEED.elder, at: ELDER, y: ROOF_Y, facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  ],
  sounds: [{ t: 0, sound: 'world', gain: 0.6 }, { t: 0.6, sound: 'wings', gain: 0.7 }],
};

/** What the bazaar already says; after a word about the bird, if she was sent. */
function meet({ pigeon, wayIn, ...how }: Deeds): Shot[] {
  const [said, answered] = RUMOURS[rumour(how)];
  if (!pigeon) return [{ ...together(6.2, [0.8, 'elder', said], [4.2, 'arman', answered]), ...onTheRoof }];
  return [
    { ...together(5.6, [0.8, 'elder', 'The bird was home before you.'], [3.2, 'arman', SHE_DID_NOT[wayIn ?? 'gate']]), ...onTheRoof },
    face('elder', 3.9, [0.4, said]),
    face('arman', 2.6, [0.4, answered]),
  ];
}

const unnamed = (): Shot[] => [
  face('elder', 3.8, [0.6, 'And the others? Who sent you their names?']),
  face('arman', 2.4),
];

/** The mason from the cells. What he has to tell, Arman may have seen. */
const visitor = (sacks: boolean): Shot[] => [
  {
    duration: 4.2, lines: [{ at: 0.6, speaker: SPEAKER.elder, text: 'Someone here says you opened a door.' }],
    cast: [
      { id: 'mason', role: 'civilian', seed: SEED.mason, at: MASON, y: ROOF_Y, facing: facingToward(MASON, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
      { id: 'elder', facing: facingToward(ELDER, MASON), look: 'mason' },
      { id: 'arman', facing: facingToward(ARMAN, MASON), look: 'mason' },
    ],
    camera: (op) => op.single('elder', { size: SIZE.medium, seconds: 4.2, with: 'mason' }),
  },
  { ...asked('mason', 5.2, [0.4, 'I asked what was under the marble. They gave me eleven days to forget it.']), cast: [{ id: 'mason', anims: [{ t: 0.2, anim: 'talk' }] }] },
  { ...(sacks ? asked('arman', 2.4, [0.3, 'Saltpetre. I saw it.']) : asked('arman', 1.8, [0.3, 'What was it?'])), cast: [{ id: 'mason', anims: [{ t: 0, anim: 'idle' }] }] },
  asked('mason', 3.2, [0.5, sacks ? 'Then you can count. Enough for a war.' : 'Saltpetre. Enough for a war.']),
  asked('arman', 1.7, [0.4, 'Whose?']),
  asked('mason', 3, [0.6, 'That is what I asked them.']),
  // At the cut he is past the lens and on his way: the two of them are as alone as Dayaram says.
  {
    ...together(4, [1.2, 'elder', 'You and I were alone tonight.']),
    cast: [
      { id: 'mason', at: [23.4, 32.9], y: ROOF_Y, walkTo: [26.4, 30.6], walkTime: 2.6, look: null, anims: [{ t: 0, anim: 'walk' }] },
      { id: 'elder', facing: facingToward(ELDER, ARMAN), look: 'arman' },
      { id: 'arman', facing: facingToward(ARMAN, ELDER), look: 'elder' },
    ],
  },
];

/** He has seen the sacks, and nobody is there to explain them. */
const underTheMarble = (): Shot[] => [
  face('arman', 3.4, [0.6, 'There is saltpetre under his marble.']),
  face('elder', 2.2, [0.6, 'How much?']),
  face('arman', 2.4, [0.5, 'Enough for a war.']),
  face('elder', 4, [1.1, 'Then somebody has already chosen a son.']),
];

/** Three months of the book. The seal is on two of them. */
const pages: Shot = {
  duration: 11.6,
  camera: [{ t: 0, pos: [20.4, 8.6, 29.8], look: [20.8, 8.3, 34], fov: 48 }],
  sheets: [{ at: 0, name: 'shawwal', sealed: -1 }, { at: 3.6, name: 'zulqada', sealed: -1 }, { at: 6.6, name: 'zulhijja' }],
  sounds: [{ t: 0, sound: 'page' }, { t: 3.6, sound: 'page' }, { t: 6.6, sound: 'page' }, { t: 9.2, sound: 'music:seal' }],
  lines: [
    { at: 0.5, speaker: SPEAKER.arman, text: 'Shawwal. Forty carts, and his seal.' },
    { at: 4, speaker: SPEAKER.arman, text: 'The next month. His seal.' },
    { at: 7, speaker: SPEAKER.arman, text: 'Then two men, a hundred rupees.' },
    { at: 9.4, speaker: SPEAKER.arman, text: 'And no seal.' },
  ],
};

const alone: Shot['cast'] = [
  { id: 'elder', facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  { id: 'arman', facing: facingToward(ARMAN, ELDER), look: 'elder' },
];

const withBook = (): Shot[] => [
  { ...face('elder', 2, [0.4, 'The book.']), cast: alone },
  face('arman', 2.4, [0.6, 'I read it.']),
  face('elder', 3.2, [0.4, 'A courier does not read what he carries.']),
  face('arman', 5.2, [0.5, 'They took his seal from his body. I thought they wanted it for their papers.']),
  pages,
  face('arman', 3.2, [0.9, 'He was alive in Shawwal.']),
];

const leftIt = (): Shot[] => [
  face('arman', 2.6, [0.6, 'I left it.']),
  face('elder', 5.6, [0.4, 'Then Ghazanfar is reading it tonight.'], [3, 'I can tell you what he will find.']),
  face('arman', 2.8, [0.4, 'A courier never reads.']),
];

const aPageOfIt = (): Shot[] => [
  face('arman', 3.4, [0.6, 'I left it. His clerk wrote me one page.']),
  face('elder', 1.8, [0.5, 'Read it.']),
  { ...face('arman', 5.8, [0.5, 'Two men, a hundred rupees.'], [2.6, 'Ghazanfar, two hundred. And the date.']), sounds: [{ t: 0.1, sound: 'page' }] },
  face('elder', 6.2, [0.5, 'Then you know what they did.'], [3, 'Only the book says what your father did.']),
];

const withoutBook = (page: boolean): Shot[] => [
  { ...face('elder', 2, [0.4, 'The book.']), cast: alone },
  ...(page ? aPageOfIt() : leftIt()),
  {
    ...face('elder', 5.4, [1, 'Your father’s seal. On every page, until the week he died.']),
    sounds: [{ t: 1, sound: 'music:seal' }],
  },
  face('arman', 2.6, [1, 'He was alive.']),
];

const heAsked = (): Shot[] => [
  face('elder', 5.4, [1.4, 'He came to me that week. He asked how a man takes back his name.']),
  face('arman', 2.6, [0.6, 'What did you tell him?']),
  face('elder', 2.4, [0.8, 'To wait.']),
  face('arman', 2.8, [0.9, 'He asked me too.']),
  together(5, [0.5, 'arman', 'I said he should not have sealed it.']),
];

function onTheMarble({ freed, sacks }: Deeds): Shot[] {
  if (freed) return visitor(sacks);
  return sacks ? underTheMarble() : [];
}

/** From behind them, over the roofs to the qila. The bird goes up from Dayaram's hands and back the way she came. */
function last({ book, page, pigeon }: Deeds, fly: ((t: number) => void) | null): Shot {
  const turned = { y: ROOF_Y, look: [QILA[0], 10, QILA[1]] as const, anims: [{ t: 0, anim: 'idle' as const }] };
  return {
    duration: 6.4,
    fadeOut: 1.2,
    cast: [{ id: 'arman', at: ARMAN, facing: facingToward(ARMAN, QILA), ...turned }, { id: 'elder', at: ELDER, facing: facingToward(ELDER, QILA), ...turned }],
    camera: [
      { t: 0, pos: [22.35, 8.55, 34.95], look: [-40, 9, 18.5], fov: 42 },
      { t: 6.4, pos: [22.75, 8.75, 34.55], look: [-40, 9.6, 18.5], fov: 42 },
    ],
    each: fly ?? undefined,
    sounds: pigeon ? [{ t: 0.9, sound: 'wings' }] : [],
    lines: [
      { at: 0.6, speaker: SPEAKER.elder, text: book ? 'What will you do with it?' : 'And now?' },
      { at: 2.8, speaker: SPEAKER.arman, text: lastWord(book, page) },
    ],
  };
}

function lastWord(book: boolean, page: boolean): string {
  if (!book) return 'Now I want the book.';
  return page ? 'Read the rest. His clerk will swear to it.' : 'Read the rest.';
}

/** Second at which she goes up, and how fast she climbs and draws away, m/s. */
const UP_AT = 0.9;
const AWAY: readonly [x: number, y: number, z: number] = [-7.4, 1.15, -1.7];
const FROM: readonly [x: number, y: number, z: number] = [19.1, 8.3, 35];

export function ending(refs: StoryRefs): Scene {
  const { deeds } = refs;
  const bird = deeds.pigeon ? makePigeon() : null;
  if (bird) {
    bird.root.visible = false;
    refs.scene.add(bird.root);
  }
  const fly = bird && ((t: number): void => {
    const s = t - UP_AT;
    bird.root.visible = s > 0;
    // She drops a little off the hand before the wings take her.
    bird.root.position.set(FROM[0] + AWAY[0] * s, FROM[1] + AWAY[1] * s - 0.5 * Math.exp(-3 * s) * Math.sin(s * 4), FROM[2] + AWAY[2] * s);
    bird.root.lookAt(bird.root.position.x + AWAY[0], bird.root.position.y + AWAY[1], bird.root.position.z + AWAY[2]);
    bird.pose(t, true);
  });
  const shots: ShotSource[] = [
    ...meet(deeds), ...(deeds.bystanders > 0 ? unnamed() : []), ...onTheMarble(deeds),
    ...(deeds.book ? withBook() : withoutBook(deeds.page)), ...heAsked(), last(deeds, fly),
  ];
  return {
    id: 'ending',
    shots,
    finish: () => {
      if (bird) refs.scene.remove(bird.root);
      refs.restorePlayer();
    },
  };
}
