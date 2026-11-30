// Prologue (~54 s): Agra at golden hour and the dying Emperor's four sons; the subahdar murdered after
// the durbar and the kotwal's convenient Rajput story; the Qasid elder's first name; the qila where Rai Mukund is today; then down behind Arman and into play.
import type { Vec3 } from '../keyframes';
import type { Scene, Shot, Vec2 } from '../types';
import { facingToward, flat, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const NORTH = 0;
const SOUTH = Math.PI;
/** The flashback is staged in the street that runs north from the bazaar to the city gate. */
const GATE_STREET: Vec2 = [0.4, 46];
/** Where Dayaram and Arman stand on the safehouse roof, beside the pigeon loft. */
const ROOF_Y = 7;
const ELDER_ON_ROOF: Vec2 = [23.9, 34.1];
const ARMAN_ON_ROOF: Vec2 = [21.9, 33.5];

const gate = (dx: number, y: number, dz: number): Vec3 => [GATE_STREET[0] + dx, y, GATE_STREET[1] + dz];

const city: Shot = {
  duration: 7,
  fadeIn: 1.2,
  card: { title: 'Agra', subtitle: 'The year 1656' },
  camera: [
    { t: 0, pos: [42, 26, -14], look: [-30, 4, 4], fov: 50 },
    { t: 7, pos: [34, 21, 2], look: [-30, 6, 14], fov: 50 },
  ],
  lines: [{ at: 1.4, speaker: SPEAKER.arman, text: 'Agra. The Emperor who raised a white tomb for his wife is old now — and the court whispers that he is dying.' }],
};

const princes: Shot = {
  duration: 7,
  camera: [
    { t: 0, pos: [6, 19, -52], look: [0, 5, 20], fov: 52 },
    { t: 7, pos: [2.5, 12.5, -44], look: [0, 6, 30], fov: 52 },
  ],
  lines: [
    { at: 0.2, speaker: SPEAKER.arman, text: 'Four sons wait for his throne. Dara, the favourite, keeps Agra at his father’s side.' },
    { at: 3.6, speaker: SPEAKER.arman, text: 'Shuja in Bengal. Murad in Gujarat. And Aurangzeb in the Deccan, who forgives nothing.' },
  ],
};

const durbar: Shot = {
  duration: 7.5,
  grade: 'memory',
  fadeIn: 0.6,
  card: { title: 'Three months ago', subtitle: 'The night of the durbar' },
  cast: [
    { id: 'father', role: 'civilian', seed: SEED.father, at: [0.4, 52], walkTo: [0.4, 46.6], walkTime: 7.5, anims: [{ t: 0, anim: 'walk' }] },
    { id: 'bearer', role: 'civilian', seed: SEED.bearer, at: [-0.7, 52.6], walkTo: [-0.7, 47.2], walkTime: 7.5, anims: [{ t: 0, anim: 'walk' }] },
  ],
  camera: [
    { t: 0, pos: gate(1.5, 1.6, -2.6), look: gate(0, 1.5, 4), fov: 42 },
    { t: 7.5, pos: gate(1.2, 1.6, -1.8), look: gate(0, 1.4, 2), fov: 40 },
  ],
  lines: [{ at: 0.8, speaker: SPEAKER.arman, text: 'My father kept this city for the Emperor twenty years. After durbar he always walked home by the Kinari gate.' }],
};

const murder: Shot = {
  duration: 5,
  grade: 'memory',
  cast: [
    { id: 'father', at: [0.4, 46.6], facing: SOUTH, anims: [{ t: 0, anim: 'idle' }, { t: 1.9, anim: 'die', once: true }] },
    { id: 'bearer', at: [-0.7, 46.2], facing: SOUTH, anims: [{ t: 0, anim: 'idle' }, { t: 2.1, anim: 'knockback', once: true }] },
    {
      id: 'killerA', role: 'agile', seed: SEED.killerA, at: [-0.8, 50.5], walkTo: [0.1, 47.5], walkTime: 1.5, grip: 'talwar',
      anims: [{ t: 0, anim: 'run' }, { t: 1.5, anim: 'slash1', once: true }],
    },
    {
      id: 'killerB', role: 'agile', seed: SEED.killerB, at: [4.6, 48.8], walkTo: [1.6, 47.3], walkTime: 1.8, grip: 'talwar',
      anims: [{ t: 0, anim: 'run' }, { t: 1.8, anim: 'guard' }],
    },
  ],
  camera: [
    { t: 0, pos: gate(3.6, 1.5, -3.8), look: gate(0, 1.2, 0.6), fov: 44 },
    { t: 5, pos: gate(3, 1.2, -3.2), look: gate(0, 0.7, 0.4), fov: 40 },
  ],
  lines: [{ at: 2.6, speaker: SPEAKER.arman, text: 'They did not even take his purse.' }],
};

const BODY: Vec2 = [0.4, 46.6];

const rajputStory: Shot = {
  duration: 7.5,
  grade: 'memory',
  fadeOut: 0.8,
  clearCast: true,
  cast: [
    { id: 'father', role: 'civilian', seed: SEED.father, at: BODY, facing: SOUTH, held: 'die' },
    { id: 'deputy', role: 'brute', seed: SEED.deputy, at: [0.9, 48.6], facing: facingToward([0.9, 48.6], BODY), anims: [{ t: 0, anim: 'idle' }] },
    { id: 'watchman', role: 'guard', seed: SEED.watchman, at: [-1.5, 48], facing: facingToward([-1.5, 48], BODY), grip: 'spear', anims: [{ t: 0, anim: 'idle' }] },
    { id: 'bearer', role: 'civilian', seed: SEED.bearer, at: [-0.9, 45.6], facing: facingToward([-0.9, 45.6], BODY), anims: [{ t: 0, anim: 'kneel' }] },
  ],
  camera: [
    { t: 0, pos: gate(2.6, 2.5, -3.6), look: gate(-0.1, 0.9, 0.6), fov: 46 },
    { t: 7.5, pos: gate(2.2, 2.2, -3), look: gate(-0.1, 1, 0.6), fov: 42 },
  ],
  lines: [
    { at: 0.4, speaker: SPEAKER.deputy, text: 'A Rajput katar. Some blood feud from the Deccan wars. Write it so.' },
    { at: 3.8, speaker: SPEAKER.arman, text: 'By morning the court had its story. Everyone was glad to believe it.' },
  ],
};

const qasid: Shot = {
  duration: 9,
  fadeIn: 0.6,
  clearCast: true,
  card: { title: 'Today', subtitle: 'A pigeon loft above the Kinari Bazaar' },
  cast: [
    { id: 'elder', role: 'civilian', seed: SEED.elder, at: ELDER_ON_ROOF, y: ROOF_Y, facing: facingToward(ELDER_ON_ROOF, ARMAN_ON_ROOF), anims: [{ t: 0, anim: 'talk' }] },
    { id: 'arman', at: ARMAN_ON_ROOF, y: ROOF_Y, facing: facingToward(ARMAN_ON_ROOF, ELDER_ON_ROOF), anims: [{ t: 0, anim: 'idle' }] },
  ],
  camera: [
    { t: 0, pos: [22.3, 8.5, 30.6], look: [22.9, 8.1, 33.8], fov: 46 },
    { t: 9, pos: [22.6, 8.45, 31.2], look: [22.9, 8.1, 33.8], fov: 42 },
  ],
  lines: [
    { at: 0.6, speaker: SPEAKER.elder, text: 'No Rajput killed your father, Arman. Men who smile at court did. They call themselves the Iron Hand.' },
    { at: 4.9, speaker: SPEAKER.elder, text: 'Their first name is Rai Mukund — the Iron Hand’s purse. He is inside the qila today, settling accounts with the qiladar’s munshi. The gates are shut to anyone without a pass.' },
  ],
};

/** From a bazaar rooftop, west along the fort road to the qila where the mark is today. */
const fortView: Shot = {
  duration: 6.5,
  clearCast: true,
  camera: [
    { t: 0, pos: [6, 17, -3], look: [-100, 9, 2], fov: 46 },
    { t: 6.5, pos: [3, 15.5, -1], look: [-102, 11, 0], fov: 40 },
  ],
  lines: [
    { at: 0.5, speaker: SPEAKER.arman, text: 'The qila. Red walls, archers on the towers, a gate that stops everyone but the porters.' },
    { at: 3.8, speaker: SPEAKER.arman, text: 'Mukund is in there. There is always another way in.' },
  ],
};

/** From high over the south gate down to just behind Arman, where play takes over. */
function intoPlay(refs: StoryRefs): Shot {
  const { pos, look } = refs.followView;
  const spawn = flat(refs.player.position);
  return {
    duration: 4.5,
    release: 1.4,
    cast: [{ id: 'arman', at: spawn, facing: NORTH, anims: [{ t: 0, anim: 'idle' }] }],
    camera: [
      { t: 0, pos: [pos[0] + 2, pos[1] + 7, pos[2] - 5], look: [spawn[0], 1, spawn[1] + 6], fov: 55 },
      { t: 4.5, pos, look, fov: 60 },
    ],
    lines: [{ at: 0.3, speaker: SPEAKER.arman, text: 'Unseen. Unhurried. One strike — inside the qila.' }],
  };
}

export function prologue(refs: StoryRefs): Scene {
  return {
    id: 'prologue',
    shots: [city, princes, durbar, murder, rajputStory, qasid, fortView, () => intoPlay(refs)],
    finish: refs.restorePlayer,
  };
}
