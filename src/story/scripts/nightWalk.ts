// The night Jafar Beg died. He has sent his palki home and walks from his durbar with his son: a man with something to
// say, who does not quite say it. Then the watch comes, and writes down what it has been told to find.
import type { CameraKey, Vec3 } from '../keyframes';
import { SIZE } from '../operator';
import type { ActorCue, Shot, SoundCue, Vec2 } from '../types';
import { facingToward, SEED, SPEAKER } from './shared';
import { spoken, talk, type Said } from './spoken';

const SOUTH = Math.PI;
/** They walk out of the city gate, south, toward the bazaar. */
const FATHER_X = 0.75;
const ARMAN_X = -0.35;
const ROAD_X = 0.2;
/** Where they stop to talk, and where he is found. */
const STOP = 43.4;
/** Where Arman has got to when he hears it. */
const AHEAD: Vec2 = [-0.5, 36.6];
const BODY: Vec2 = [FATHER_X, STOP];
const BESIDE: Vec2 = [-0.2, STOP - 0.3];
/** An easy pace, m/s. */
const STROLL = 0.95;

/** Both men strolling south from `z` for a shot of `seconds`. */
const strolling = (z: number, seconds: number): ActorCue[] => {
  const walk = (x: number): Partial<ActorCue> => ({
    at: [x, z], walkTo: [x, z - STROLL * seconds], walkTime: seconds, anims: [{ t: 0, anim: 'walk' }],
  });
  return [{ id: 'father', role: 'civilian', seed: SEED.father, look: 'arman', ...walk(FATHER_X) }, { id: 'arman', look: 'father', ...walk(ARMAN_X) }];
};

/** A camera going backwards ahead of them at their own pace: from `eye` to `look`, both from the middle of the road at their feet. */
const ahead = (z: number, seconds: number, eye: Vec3, look: Vec3, fov: number): Pick<Shot, 'camera' | 'ease'> => {
  const key = (t: number): CameraKey => {
    const at = (p: Vec3): Vec3 => [ROAD_X + p[0], p[1], z - STROLL * t + p[2]];
    return { t, pos: at(eye), look: at(look), fov };
  };
  return { ease: 'linear', camera: [key(0), key(seconds)] };
};

function outOfTheGate(): Shot {
  const said = talk(2.2, [[SPEAKER.arman, 'You never walk without your men.']], 0.3);
  return {
    ...said,
    lit: 'father',
    fadeIn: 1,
    card: { title: 'Three months ago' },
    cast: strolling(51, said.duration),
    camera: [
      { t: 0, pos: [2.2, 1.1, 41.2], look: [0.1, 2.6, 50], fov: 40 },
      { t: said.duration, pos: [2, 1.1, 40.6], look: [0.1, 2.3, 50], fov: 38 },
    ],
    sounds: [{ t: 0, sound: 'world', gain: 0.12 }],
  };
}

function theBearers(): Shot {
  const said = talk(0.1, [
    [SPEAKER.father, 'Eight men carry my palki, Arman. One of them is paid to listen.'],
    [SPEAKER.arman, 'Paid by whom?'],
    [SPEAKER.father, 'By men I called my friends.'],
  ], 0.2);
  return { ...said, lit: 'father', cast: strolling(49.6, said.duration), ...ahead(49.6, said.duration, [0.5, 1.58, -2.5], [0.02, 1.5, 0], 38) };
}

/** The stroll ends where they stop for good. */
function fourSons(): Shot {
  const said = talk(0.3, [[SPEAKER.father, 'The Emperor is dying. Four sons will fight for his throne, and somebody is already selling them the war.']], 0.3);
  const from = STOP + STROLL * said.duration;
  return { ...said, focus: 'father', cast: strolling(from, said.duration), ...ahead(from, said.duration, [-0.25, 1.62, -1.75], [0.5, 1.55, 0], 34) };
}

/** One face while `said`, from `from` s in until `tail` s after. */
function single(id: 'father' | 'arman', from: number, said: readonly Said[], tail: number): Shot {
  const words = talk(from, said, tail);
  return { ...words, focus: id, camera: (op) => op.single(id, { size: SIZE.close, seconds: words.duration, with: id === 'father' ? 'arman' : 'father' }) };
}

const standing: ActorCue[] = [
  { id: 'father', at: BODY, facing: facingToward(BODY, BESIDE), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  { id: 'arman', at: [BESIDE[0] - 0.3, BESIDE[1]], facing: facingToward(BESIDE, BODY), look: 'father', anims: [{ t: 0, anim: 'idle' }] },
];

/** The question he cannot ask outright. */
const askedAndAnswered = (): Shot[] => [
  { ...single('arman', 0.2, [[SPEAKER.arman, 'Then stop them. You govern this city.']], 0.3), cast: standing },
  single('father', 0.4, [[SPEAKER.father, 'If a man has put his seal to something wicked … can he take it back?']], 0.3),
  single('arman', 0.2, [[SPEAKER.arman, 'He should never have sealed it.']], 0.2),
  single('father', 0, [[SPEAKER.father, 'No. He should not.', 1]], 0.4),
];

/** Seconds of goAhead: the last thing his father says, a silence, and two men coming out of the gate behind. */
const AHEAD_SECONDS = 4.6;

/** Arman comes toward us, pleased to be trusted with nothing. Behind him two men walk out of the gate. */
const goAhead: Shot = {
  lit: 'father',
  duration: AHEAD_SECONDS,
  cast: [
    { id: 'arman', at: [AHEAD[0], 41.6], walkTo: AHEAD, walkTime: AHEAD_SECONDS, look: null, anims: [{ t: 0, anim: 'walk' }] },
    { id: 'father', at: BODY, facing: SOUTH, look: null, anims: [{ t: 0, anim: 'idle' }] },
    { id: 'killerA', role: 'agile', seed: SEED.killerA, at: [-0.9, 53], walkTo: [0.4, 45], walkFrom: 1, walkTime: 3.6, anims: [{ t: 0, anim: 'idle' }, { t: 1, anim: 'walk' }], grip: 'talwar' },
    { id: 'killerB', role: 'agile', seed: SEED.killerB, at: [2, 53], walkTo: [1.6, 45.6], walkFrom: 1.3, walkTime: 3.3, anims: [{ t: 0, anim: 'idle' }, { t: 1.3, anim: 'walk' }], grip: 'talwar' },
  ],
  camera: [
    { t: 0, pos: [0.9, 1.45, 32.4], look: [0.1, 1.35, 44], fov: 27 },
    { t: AHEAD_SECONDS, pos: [0.9, 1.45, 32.2], look: [0.1, 1.35, 44], fov: 25 },
  ],
  lines: spoken(0.2, [[SPEAKER.father, 'Go on ahead. I am right behind you.']]).lines,
};

/** We stay on his face: what happens is behind him. */
const heard: Shot = {
  duration: 2.5,
  focus: 'arman',
  cast: [{ id: 'arman', at: AHEAD, facing: SOUTH, look: null, anims: [{ t: 0, anim: 'idle' }] }],
  camera: (op) => op.single('arman', { size: SIZE.close, seconds: 2.5 }),
  sounds: [
    { t: 0.5, sound: 'hit_cloth', at: [BODY[0], 1, BODY[1]], gain: 1.6 }, { t: 0.62, sound: 'guard_pain', at: [BODY[0], 1.4, BODY[1]] },
    { t: 1.3, sound: 'body_fall', at: [BODY[0], 0, BODY[1]], gain: 1.6 },
  ],
};

const run: Shot = {
  lit: 'arman',
  duration: 2.5,
  cast: [
    { id: 'father', at: BODY, facing: SOUTH, held: 'die' },
    { id: 'arman', at: AHEAD, walkTo: [BESIDE[0], BESIDE[1] - 0.6], walkTime: 1.9, anims: [{ t: 0, anim: 'run' }, { t: 1.9, anim: 'idle' }] },
    { id: 'killerA', at: [-0.4, 46], walkTo: [-0.6, 51.3], walkTime: 1.5, anims: [{ t: 0, anim: 'run' }] },
    { id: 'killerB', at: [1.8, 46.6], walkTo: [1.4, 51.3], walkTime: 1.4, anims: [{ t: 0, anim: 'run' }] },
  ],
  camera: [{ t: 0, pos: [-1.7, 1, 34.6], look: [0.3, 0.9, 43], fov: 42 }, { t: 2.5, pos: [-1.6, 1, 36.4], look: [0.4, 0.8, 43], fov: 42 }],
};

const kneels: Shot = {
  lit: 'arman',
  duration: 3,
  fadeOut: 1,
  clearCast: true,
  cast: [
    { id: 'father', role: 'civilian', seed: SEED.father, at: BODY, facing: SOUTH, held: 'die' },
    { id: 'arman', at: BESIDE, facing: facingToward(BESIDE, BODY), look: 'father', anims: [{ t: 0, anim: 'kneel' }] },
  ],
  camera: (op) => op.two('arman', 'father', { size: SIZE.wide, seconds: 3, push: 0.12 }),
  sounds: [{ t: 0.3, sound: 'music:grief' }],
};

const DEPUTY: Vec2 = [2.1, 44.9];
const WATCHMAN: Vec2 = [0.2, 45.4];
function report(id: 'deputy' | 'watchman', from: number, said: readonly Said[], tail: number): Shot {
  const words = talk(from, said, tail);
  const other = id === 'deputy' ? 'watchman' : 'deputy';
  return { ...words, focus: id, camera: (op) => op.single(id, { size: SIZE.close, seconds: words.duration, with: other, helmet: true }) };
}

function theWatch(): Shot[] {
  const found = talk(0.8, [[SPEAKER.watchman, 'His purse is still here, huzoor. Only the seal is gone.']], 0.3);
  const written = talk(0.6, [[SPEAKER.deputy, 'There is now.']], 1.4);
  return [
    {
      ...found, fadeIn: 0.7, lit: 'watchman',
      cast: [
        { id: 'deputy', role: 'brute', seed: SEED.deputy, at: DEPUTY, facing: facingToward(DEPUTY, WATCHMAN), look: 'watchman', anims: [{ t: 0, anim: 'idle' }] },
        { id: 'watchman', role: 'guard', seed: SEED.watchman, at: WATCHMAN, facing: facingToward(WATCHMAN, BODY), look: 'father', grip: 'spear', anims: [{ t: 0, anim: 'idle' }] },
      ],
      camera: [
        { t: 0, pos: [-2.6, 1.9, 40.2], look: [0.8, 1, 44.4], fov: 44 },
        { t: found.duration, pos: [-2.2, 1.8, 40.6], look: [0.8, 1.05, 44.4], fov: 42 },
      ],
    },
    {
      ...report('deputy', 0.2, [[SPEAKER.deputy, 'Write: one Rajput dagger, beside the body.']], 0.3),
      cast: [{ id: 'watchman', facing: facingToward(WATCHMAN, DEPUTY), look: 'deputy' }],
    },
    report('watchman', 0.1, [[SPEAKER.watchman, 'There is no dagger, huzoor.']], 0.2),
    // The answer is heard on the boy’s face.
    { ...written, fadeOut: 0.9, focus: 'arman', camera: (op) => op.single('arman', { size: SIZE.medium, seconds: written.duration, push: 0.1 }) },
  ];
}

/** Seconds between two steps of a stroll, and between two men in step but not quite. */
const PACE = 0.62;
const BEHIND = 0.21;
/** Seconds one stretch of crickets lasts, less what it shares with the next. */
const TRILL = 2.6;

/** What is heard of a night with nobody in it: crickets, and the steps of whoever walks. */
function nightAir({ duration, cast = [], sounds = [] }: Shot): SoundCue[] {
  const every = (seconds: number, from = 0): number[] => Array.from({ length: Math.ceil((duration - from) / seconds) }, (_, i) => from + i * seconds);
  const walkers = cast.filter((c) => c.anims?.[0].anim === 'walk').length;
  const steps = Array.from({ length: walkers }, (_, i) => every(PACE, 0.15 + i * BEHIND)).flat().map((t) => ({ t, sound: 'tread', gain: 0.8 }));
  return [...every(TRILL).map((t) => ({ t, sound: 'cricket' })), ...steps, ...sounds].sort((a, b) => a.t - b.t);
}

/** The street is theirs that night: today's crowd is kept off it. */
export function nightWalk(): Shot[] {
  const shots = [outOfTheGate(), theBearers(), fourSons(), ...askedAndAnswered(), goAhead, heard, run, kneels, ...theWatch()];
  return shots.map((shot) => ({ ...shot, grade: 'night', emptyStreets: true, sounds: nightAir(shot) }));
}
