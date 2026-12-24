// The night Jafar Beg died. He has sent his palki home and walks from his durbar with his son: a man with something to
// say, who does not quite say it. Then the watch comes, and writes down what it has been told to find.
import type { CameraKey, Vec3 } from '../keyframes';
import { SIZE } from '../operator';
import type { ActorCue, Shot, SoundCue, Vec2 } from '../types';
import { facingToward, SEED, SPEAKER } from './shared';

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

const outOfTheGate: Shot = {
  lit: 'father',
  duration: 5,
  fadeIn: 1,
  card: { title: 'Three months ago' },
  cast: strolling(51, 5),
  camera: [
    { t: 0, pos: [2.2, 1.1, 41.2], look: [0.1, 2.6, 50], fov: 40 },
    { t: 5, pos: [2, 1.1, 40.6], look: [0.1, 2.3, 50], fov: 38 },
  ],
  sounds: [{ t: 0, sound: 'world', gain: 0.12 }],
  lines: [{ at: 2.6, speaker: SPEAKER.arman, text: 'You sent the palki home.' }],
};

const sixteenEars: Shot = {
  lit: 'father',
  duration: 7.4,
  cast: strolling(49.6, 7.4),
  ...ahead(49.6, 7.4, [0.5, 1.58, -2.5], [0.02, 1.5, 0], 38),
  lines: [
    { at: 0.1, speaker: SPEAKER.father, text: 'Eight bearers. Sixteen ears.' },
    { at: 2.5, speaker: SPEAKER.arman, text: 'Rai Mukund greeted you tonight. You looked at the wall.' },
    { at: 5.6, speaker: SPEAKER.father, text: 'He sells marble.' },
  ],
};

const fourSons: Shot = {
  duration: 6.2,
  focus: 'father',
  cast: strolling(49.3, 6.2),
  ...ahead(49.3, 6.2, [-0.25, 1.62, -1.75], [0.5, 1.55, 0], 34),
  lines: [
    { at: 0.4, speaker: SPEAKER.father, text: 'The Emperor coughs in Delhi, and all Agra counts his sons.' },
    { at: 3.6, speaker: SPEAKER.father, text: 'Four sons. One throne. It is a bad sum.' },
  ],
};

const single = (id: 'father' | 'arman', seconds: number): Shot => ({
  duration: seconds, focus: id, camera: (op) => op.single(id, { size: SIZE.close, seconds, with: id === 'father' ? 'arman' : 'father' }),
});

const standing: ActorCue[] = [
  { id: 'father', at: BODY, facing: facingToward(BODY, BESIDE), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
  { id: 'arman', at: [BESIDE[0] - 0.3, BESIDE[1]], facing: facingToward(BESIDE, BODY), look: 'father', anims: [{ t: 0, anim: 'idle' }] },
];

const askedAndAnswered: Shot[] = [
  {
    ...single('father', 5), cast: standing,
    lines: [{ at: 1, speaker: SPEAKER.father, text: 'Arman. If a man puts his seal to a thing, and wishes it back?' }],
  },
  { ...single('arman', 2.7), lines: [{ at: 0.4, speaker: SPEAKER.arman, text: 'Then he should not have sealed it.' }] },
  {
    ...single('father', 5.7),
    lines: [{ at: 1.5, speaker: SPEAKER.father, text: 'No.' }, { at: 3, speaker: SPEAKER.father, text: 'Go on ahead. Tell them to keep the food warm.' }],
  },
];

/** Arman comes toward us, pleased to be trusted with nothing. Behind him two men walk out of the gate. */
const goAhead: Shot = {
  lit: 'father',
  duration: 5.2,
  cast: [
    { id: 'arman', at: [AHEAD[0], 41.6], walkTo: AHEAD, walkTime: 5.2, look: null, anims: [{ t: 0, anim: 'walk' }] },
    { id: 'father', at: BODY, facing: SOUTH, look: null, anims: [{ t: 0, anim: 'idle' }] },
    { id: 'killerA', role: 'agile', seed: SEED.killerA, at: [-0.9, 53], walkTo: [0.4, 45], walkFrom: 1.3, walkTime: 3.9, anims: [{ t: 0, anim: 'idle' }, { t: 1.3, anim: 'walk' }], grip: 'talwar' },
    { id: 'killerB', role: 'agile', seed: SEED.killerB, at: [2, 53], walkTo: [1.6, 45.6], walkFrom: 1.6, walkTime: 3.6, anims: [{ t: 0, anim: 'idle' }, { t: 1.6, anim: 'walk' }], grip: 'talwar' },
  ],
  camera: [
    { t: 0, pos: [0.9, 1.45, 32.4], look: [0.1, 1.35, 44], fov: 27 },
    { t: 5.2, pos: [0.9, 1.45, 32.2], look: [0.1, 1.35, 44], fov: 25 },
  ],
};

/** We stay on his face: what happens is behind him. */
const heard: Shot = {
  ...single('arman', 2.4),
  cast: [{ id: 'arman', at: AHEAD, facing: SOUTH, look: null, anims: [{ t: 0, anim: 'idle' }] }],
  camera: (op) => op.single('arman', { size: SIZE.close, seconds: 2.4 }),
  sounds: [
    { t: 0.5, sound: 'hit_cloth', at: [BODY[0], 1, BODY[1]], gain: 1.6 }, { t: 0.62, sound: 'guard_pain', at: [BODY[0], 1.4, BODY[1]] },
    { t: 1.3, sound: 'body_fall', at: [BODY[0], 0, BODY[1]], gain: 1.6 },
  ],
};

const run: Shot = {
  lit: 'arman',
  duration: 2.2,
  cast: [
    { id: 'father', at: BODY, facing: SOUTH, held: 'die' },
    { id: 'arman', at: AHEAD, walkTo: [BESIDE[0], BESIDE[1] - 0.6], walkTime: 1.9, anims: [{ t: 0, anim: 'run' }, { t: 1.9, anim: 'idle' }] },
    { id: 'killerA', at: [-0.4, 46], walkTo: [-0.6, 51.3], walkTime: 1.5, anims: [{ t: 0, anim: 'run' }] },
    { id: 'killerB', at: [1.8, 46.6], walkTo: [1.4, 51.3], walkTime: 1.4, anims: [{ t: 0, anim: 'run' }] },
  ],
  camera: [{ t: 0, pos: [-1.7, 1, 34.6], look: [0.3, 0.9, 43], fov: 42 }, { t: 2.2, pos: [-1.6, 1, 36.4], look: [0.4, 0.8, 43], fov: 42 }],
};

const kneels: Shot = {
  lit: 'arman',
  duration: 4.4,
  fadeOut: 1,
  clearCast: true,
  cast: [
    { id: 'father', role: 'civilian', seed: SEED.father, at: BODY, facing: SOUTH, held: 'die' },
    { id: 'arman', at: BESIDE, facing: facingToward(BESIDE, BODY), look: 'father', anims: [{ t: 0, anim: 'kneel' }] },
  ],
  camera: (op) => op.two('arman', 'father', { size: SIZE.wide, seconds: 4.4, push: 0.12 }),
  sounds: [{ t: 0.3, sound: 'music:grief' }],
};

const DEPUTY: Vec2 = [2.1, 44.9];
const WATCHMAN: Vec2 = [0.2, 45.4];
const report = (id: 'deputy' | 'watchman', seconds: number): Shot => ({
  duration: seconds, focus: id, camera: (op) => op.single(id, { size: SIZE.close, seconds, with: id === 'deputy' ? 'watchman' : 'deputy', helmet: true }),
});

const theWatch: Shot[] = [
  {
    duration: 5.2, fadeIn: 0.7, lit: 'watchman',
    cast: [
      { id: 'deputy', role: 'brute', seed: SEED.deputy, at: DEPUTY, facing: facingToward(DEPUTY, WATCHMAN), look: 'watchman', anims: [{ t: 0, anim: 'idle' }] },
      { id: 'watchman', role: 'guard', seed: SEED.watchman, at: WATCHMAN, facing: facingToward(WATCHMAN, BODY), look: 'father', grip: 'spear', anims: [{ t: 0, anim: 'idle' }] },
    ],
    camera: [
      { t: 0, pos: [-2.6, 1.9, 40.2], look: [0.8, 1, 44.4], fov: 44 },
      { t: 5.2, pos: [-2.2, 1.8, 40.6], look: [0.8, 1.05, 44.4], fov: 42 },
    ],
    lines: [{ at: 1.4, speaker: SPEAKER.watchman, text: 'His purse is here, huzoor. His seal is not.' }],
  },
  {
    ...report('deputy', 5), cast: [{ id: 'watchman', facing: facingToward(WATCHMAN, DEPUTY), look: 'deputy' }],
    lines: [{ at: 0.4, speaker: SPEAKER.deputy, text: 'Write what is here.' }, { at: 2.3, speaker: SPEAKER.deputy, text: 'One katar. Rajput work.' }],
  },
  { ...report('watchman', 2), lines: [{ at: 0.3, speaker: SPEAKER.watchman, text: 'There was no …' }] },
  { ...report('deputy', 2.4), lines: [{ at: 0.4, speaker: SPEAKER.deputy, text: 'Beside the body.' }] },
  {
    duration: 6.4, fadeOut: 0.9, focus: 'arman',
    camera: (op) => op.single('arman', { size: SIZE.medium, seconds: 6.4, push: 0.1 }),
    lines: [
      { at: 0.6, speaker: SPEAKER.deputy, text: 'Who is the boy?' },
      { at: 2.2, speaker: SPEAKER.watchman, text: 'The son.' },
      { at: 3.8, speaker: SPEAKER.deputy, text: 'Then write quickly.' },
    ],
  },
];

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
  const shots = [outOfTheGate, sixteenEars, fourSons, ...askedAndAnswered, goAhead, heard, run, kneels, ...theWatch];
  return shots.map((shot) => ({ ...shot, grade: 'night', emptyStreets: true, sounds: nightAir(shot) }));
}
