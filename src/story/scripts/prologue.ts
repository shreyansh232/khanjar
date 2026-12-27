// The opening (~2 min). A seal comes down on a pass; the city it governed; the night its owner sent his palki home and
// walked with his son, and what the watch wrote about it (nightWalk.ts); then a pigeon loft, a name, and the qila.
import type { Scene, Shot, ShotSource, Vec2 } from '../types';
import { SIZE } from '../operator';
import { nightWalk } from './nightWalk';
import { facingToward, flat, SEED, SPEAKER } from './shared';
import { talk, type Said } from './spoken';
import type { StoryRefs } from './refs';

const NORTH = 0;
/** Where Dayaram and Arman stand on the safehouse roof, beside the pigeon loft. */
const ROOF_Y = 7;
const ELDER: Vec2 = [23.7, 34.3];
const ARMAN: Vec2 = [22.1, 33.6];

function sealed(refs: StoryRefs): Shot {
  return {
    ...talk(0.5, [[SPEAKER.arman, 'My father’s seal opened every gate in Agra. For eleven years, this city moved at his word.']], 0.3),
    waitFor: refs.cityDrawn, // the paper covers the city until then
    fadeIn: 0.8,
    camera: [{ t: 0, pos: [42, 26, -14], look: [-30, 4, 4], fov: 50 }],
    sheets: [{ at: 0, name: 'pass', sealed: 1.7 }],
    sounds: [{ t: 0.3, sound: 'music:calm_1' }, { t: 0.4, sound: 'quill', gain: 0.6 }, { t: 1.7, sound: 'stamp' }],
  };
}

function city(): Shot {
  const said = talk(0.5, [[SPEAKER.arman, 'Then one night he sent his men home, and asked me to walk with him.']], 0.3);
  return {
    ...said,
    card: { title: 'Agra', subtitle: 'The year 1656' },
    camera: [
      { t: 0, pos: [42, 26, -14], look: [-30, 4, 4], fov: 50 },
      { t: said.duration, pos: [34, 21, 2], look: [-30, 6, 14], fov: 50 },
    ],
  };
}

const title: Shot = {
  duration: 2.5,
  black: true,
  clearCast: true,
  card: { title: 'Khanjar' },
  camera: [{ t: 0, pos: [22.3, 8.5, 30.6], look: [22.9, 8.1, 33.8], fov: 46 }],
  sounds: [{ t: 0.2, sound: 'music:struck' }],
};

/** One face in the loft while `said`, from `from` s in until `tail` s after. */
function face(id: 'elder' | 'arman', from: number, said: readonly Said[], tail = 0.3): Shot {
  const words = talk(from, said, tail);
  const other = id === 'elder' ? 'arman' : 'elder';
  return { ...words, focus: id, camera: (op) => op.single(id, { size: SIZE.close, seconds: words.duration, with: other }) };
}

const elderSpeaks = [{ id: 'elder', anims: [{ t: 0.2, anim: 'talk' as const }] }];
const elderListens = [{ id: 'elder', anims: [{ t: 0, anim: 'idle' as const }] }];

/** The loft, three months on. Every setup is found by the operator, on the roof as it stands. */
function loft(): ShotSource[] {
  const accused = talk(0.8, [[SPEAKER.arman, 'Three months, Dayaram. My father’s killers sleep in soft beds, and you feed pigeons.']], 0.3);
  const together: Shot = {
    ...accused,
    fadeIn: 0.7,
    card: { title: 'Three months later', subtitle: 'A pigeon loft above the Kinari Bazaar' },
    cast: [
      { id: 'elder', role: 'civilian', seed: SEED.elder, at: ELDER, y: ROOF_Y, facing: facingToward(ELDER, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
      { id: 'arman', at: ARMAN, y: ROOF_Y, facing: facingToward(ARMAN, ELDER), look: 'elder', anims: [{ t: 0, anim: 'idle' }] },
    ],
    camera: (op) => op.two('arman', 'elder', { size: SIZE.wide, seconds: accused.duration }),
    sounds: [{ t: 0, sound: 'world', gain: 1 }, { t: 0.4, sound: 'wings' }, { t: 1, sound: 'music:calm_2' }],
  };
  return [
    together,
    { ...face('elder', 0.3, [[SPEAKER.elder, 'If I had given you a name that night, you would have walked in by their front door and died there.']], 0.2), cast: elderSpeaks },
    { ...face('arman', 0.3, [[SPEAKER.arman, 'And now?']], 0.6), cast: elderListens },
    {
      ...face('elder', 0.2, [
        [SPEAKER.elder, 'Now you will use the roof.'],
        [SPEAKER.elder, 'Rai Mukund. He sells marble to the Emperor. He paid for the dagger.', 0.3],
      ]),
      cast: elderSpeaks,
    },
    { ...face('arman', 0.4, [[SPEAKER.arman, 'He ate at our table.']]), cast: elderListens },
    { ...face('elder', 0.2, [[SPEAKER.elder, 'He writes down every coin, even that one. Bring me his book.']]), cast: elderSpeaks },
  ];
}

/** From a bazaar rooftop, west along the fort road to the qila, while they finish. */
function qila(): Shot {
  const said = talk(0.3, [
    [SPEAKER.elder, 'He is in the qila until dark. Nobody goes in without his paper.'],
    [SPEAKER.arman, 'And Mukund himself?'],
  ], 0.2);
  return {
    ...said,
    clearCast: true,
    camera: [
      { t: 0, pos: [6, 17, -3], look: [-100, 9, 2], fov: 44 },
      { t: said.duration, pos: [3, 15.5, -1], look: [-102, 11, 0], fov: 37 },
    ],
    sounds: [{ t: 0.2, sound: 'bell', gain: 0.6 }],
  };
}

/** From high over the south gate down to just behind Arman, where play takes over. */
function intoPlay(refs: StoryRefs): Shot {
  const { pos, look } = refs.followView;
  const spawn = flat(refs.player.position);
  const answer = talk(0.1, [[SPEAKER.elder, 'I asked for the book. The man is between you and your father.']], 0.1);
  return {
    ...answer,
    release: 1.4,
    cast: [{ id: 'arman', at: spawn, facing: NORTH, look: null, anims: [{ t: 0, anim: 'idle' }] }],
    camera: [
      { t: 0, pos: [pos[0] + 2, pos[1] + 7, pos[2] - 5], look: [spawn[0], 1, spawn[1] + 6], fov: 55 },
      { t: answer.duration, pos, look, fov: 60 },
    ],
  };
}

export function prologue(refs: StoryRefs): Scene {
  return {
    id: 'prologue',
    shots: [sealed(refs), city(), ...nightWalk(), title, ...loft(), qila(), () => intoPlay(refs)],
    clearSet: { around: () => [0, 0, 0], radius: 0, keep: [refs.player.character.root] },
    finish: refs.restorePlayer,
  };
}
