// The opening (~100 s). A seal comes down on a pass; the city it governed; the night its owner sent his palki home and
// walked with his son, and what the watch wrote about it (nightWalk.ts); then a pigeon loft, a name, and the qila.
import type { Scene, Shot, ShotSource, Vec2 } from '../types';
import { SIZE } from '../operator';
import { nightWalk } from './nightWalk';
import { facingToward, flat, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const NORTH = 0;
/** Where Dayaram and Arman stand on the safehouse roof, beside the pigeon loft. */
const ROOF_Y = 7;
const ELDER: Vec2 = [23.7, 34.3];
const ARMAN: Vec2 = [22.1, 33.6];

const sealed = (refs: StoryRefs): Shot => ({
  duration: 5.6,
  waitFor: refs.cityDrawn, // the paper covers the city until then
  fadeIn: 0.8,
  camera: [{ t: 0, pos: [42, 26, -14], look: [-30, 4, 4], fov: 50 }],
  sheets: [{ at: 0, name: 'pass', sealed: 1.7 }],
  sounds: [{ t: 0.3, sound: 'music:calm_1' }, { t: 0.4, sound: 'quill', gain: 0.6 }, { t: 1.7, sound: 'stamp' }],
  lines: [{ at: 2.5, speaker: SPEAKER.arman, text: 'I learned my letters from my father’s seal.' }],
});

const city: Shot = {
  duration: 6.4,
  card: { title: 'Agra', subtitle: 'The year 1656' },
  camera: [
    { t: 0, pos: [42, 26, -14], look: [-30, 4, 4], fov: 50 },
    { t: 6.4, pos: [34, 21, 2], look: [-30, 6, 14], fov: 50 },
  ],
  lines: [{ at: 1.2, speaker: SPEAKER.arman, text: 'For eleven years, nothing moved in this city without it.' }],
};

const title: Shot = {
  duration: 3.4,
  black: true,
  clearCast: true,
  card: { title: 'Khanjar' },
  camera: [{ t: 0, pos: [22.3, 8.5, 30.6], look: [22.9, 8.1, 33.8], fov: 46 }],
  sounds: [{ t: 0.2, sound: 'music:struck' }],
};

/** The loft, three months on. Every setup is found by the operator, on the roof as it stands. */
function loft(): ShotSource[] {
  const elder = (seconds: number): Shot => ({
    duration: seconds, focus: 'elder', camera: (op) => op.single('elder', { size: SIZE.close, seconds, with: 'arman' }),
  });
  const arman = (seconds: number): Shot => ({
    duration: seconds, focus: 'arman', camera: (op) => op.single('arman', { size: SIZE.close, seconds, with: 'elder' }),
  });
  const together: Shot = {
    duration: 4.8,
    fadeIn: 0.7,
    card: { title: 'Three months later', subtitle: 'A pigeon loft above the Kinari Bazaar' },
    cast: [
      { id: 'elder', role: 'civilian', seed: SEED.elder, at: ELDER, y: ROOF_Y, facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
      { id: 'arman', at: ARMAN, y: ROOF_Y, facing: facingToward(ARMAN, ELDER), look: 'elder', anims: [{ t: 0, anim: 'idle' }] },
    ],
    camera: (op) => op.two('arman', 'elder', { size: SIZE.wide, seconds: 4.8 }),
    sounds: [{ t: 0, sound: 'world', gain: 1 }, { t: 0.4, sound: 'wings' }, { t: 1, sound: 'music:calm_2' }],
    lines: [{ at: 1.5, speaker: SPEAKER.arman, text: 'Three months you have talked to me about pigeons.' }],
  };
  return [
    together,
    {
      ...elder(5.6), cast: [{ id: 'elder', anims: [{ t: 0.2, anim: 'talk' }] }],
      lines: [{ at: 0.4, speaker: SPEAKER.elder, text: 'A name is a letter, Arman. Once it leaves my hand, I cannot call it back.' }],
    },
    { ...arman(1.9), cast: [{ id: 'elder', anims: [{ t: 0, anim: 'idle' }] }], lines: [{ at: 0.3, speaker: SPEAKER.arman, text: 'Give it to me.' }] },
    { ...elder(2.6), lines: [{ at: 0.7, speaker: SPEAKER.elder, text: 'Rai Mukund.' }] },
    { ...arman(3), lines: [{ at: 1.2, speaker: SPEAKER.arman, text: 'He sells marble.' }] },
    {
      ...elder(6.9), cast: [{ id: 'elder', anims: [{ t: 0.2, anim: 'talk' }] }],
      lines: [
        { at: 0.3, speaker: SPEAKER.elder, text: 'He paid the two men. It is in his book. He writes everything down.' },
        { at: 3.9, speaker: SPEAKER.elder, text: 'He is in the qila until dark, going over his accounts.' },
      ],
    },
  ];
}

/** From a bazaar rooftop, west along the fort road to the qila, while they finish. */
const qila: Shot = {
  duration: 7,
  clearCast: true,
  camera: [
    { t: 0, pos: [6, 17, -3], look: [-100, 9, 2], fov: 44 },
    { t: 7, pos: [3, 15.5, -1], look: [-102, 11, 0], fov: 37 },
  ],
  sounds: [{ t: 0.2, sound: 'bell', gain: 0.6 }],
  lines: [
    { at: 0.5, speaker: SPEAKER.elder, text: 'Bring me the book. Do not read it on the road.' },
    { at: 3.4, speaker: SPEAKER.arman, text: 'Why?' },
    { at: 4.7, speaker: SPEAKER.elder, text: 'A courier never does.' },
  ],
};

/** From high over the south gate down to just behind Arman, where play takes over. */
function intoPlay(refs: StoryRefs): Shot {
  const { pos, look } = refs.followView;
  const spawn = flat(refs.player.position);
  return {
    duration: 4.2,
    release: 1.4,
    cast: [{ id: 'arman', at: spawn, facing: NORTH, look: null, anims: [{ t: 0, anim: 'idle' }] }],
    camera: [
      { t: 0, pos: [pos[0] + 2, pos[1] + 7, pos[2] - 5], look: [spawn[0], 1, spawn[1] + 6], fov: 55 },
      { t: 4.2, pos, look, fov: 60 },
    ],
  };
}

export function prologue(refs: StoryRefs): Scene {
  return {
    id: 'prologue',
    shots: [sealed(refs), city, ...nightWalk(), title, ...loft(), qila, () => intoPlay(refs)],
    clearSet: { around: () => [0, 0, 0], radius: 0, keep: [refs.player.character.root] },
    finish: refs.restorePlayer,
  };
}
