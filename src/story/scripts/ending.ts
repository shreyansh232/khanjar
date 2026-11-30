// Ending (~15.6 s) on the safehouse roof: what the Iron Hand is buying with the coming war — read by Arman
// from Rai Mukund's ledger if he took it, learned from the Qasid's informants if not — and his father's seal.
import type { Scene, Shot, Vec2 } from '../types';
import { around, facingToward, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const ROOF_Y = 7;
/** Arman on the reed mat, Dayaram stepping out from the pigeon loft. */
const ARMAN_AT: Vec2 = [21.9, 33.6];
const ELDER_AT: Vec2 = [23.7, 34.3];
const ARMAN_FACING = facingToward(ARMAN_AT, ELDER_AT);
const ELDER_FACING = facingToward(ELDER_AT, ARMAN_AT);

const cast = [
  { id: 'arman', at: ARMAN_AT, y: ROOF_Y, facing: ARMAN_FACING, anims: [{ t: 0, anim: 'idle' as const }] },
  { id: 'elder', role: 'civilian' as const, seed: SEED.elder, at: ELDER_AT, y: ROOF_Y, facing: ELDER_FACING, anims: [{ t: 0, anim: 'talk' as const }] },
];

/** Arman answers differently once he has read the ledger himself. */
const seen = (ledger: boolean): Shot => ({
  duration: 3.6,
  fadeIn: 0.5,
  cast,
  camera: [
    { t: 0, pos: [22.4, 8.5, 30.7], look: [22.8, 8.1, 34], fov: 46 },
    { t: 3.6, pos: [22.6, 8.45, 31.2], look: [22.8, 8.1, 34], fov: 42 },
  ],
  lines: ledger
    ? [
      { at: 0.2, speaker: SPEAKER.elder, text: 'You were inside the qila. Did you reach his desk?' },
      { at: 1.5, speaker: SPEAKER.arman, text: 'I did. I have read it myself.' },
    ]
    : [
      { at: 0.2, speaker: SPEAKER.elder, text: 'You were seen?' },
      { at: 1.3, speaker: SPEAKER.arman, text: 'Only by him. I wanted him to know my face.' },
    ],
});

/** Over Arman's shoulder onto Dayaram. */
const ledgerShot = (read: boolean): Shot => ({
  duration: 4.4,
  camera: [
    { t: 0, pos: around(ARMAN_AT, ARMAN_FACING, -0.9, 0.45, ROOF_Y + 1.75), look: around(ELDER_AT, 0, 0, 0, ROOF_Y + 1.5), fov: 40 },
    { t: 4.4, pos: around(ARMAN_AT, ARMAN_FACING, -0.75, 0.42, ROOF_Y + 1.72), look: around(ELDER_AT, 0, 0, 0, ROOF_Y + 1.5), fov: 37 },
  ],
  lines: [read
    ? { at: 0.2, speaker: SPEAKER.arman, text: 'Saltpetre in the marble carts. Grain held off the markets. Eleven lakh lent to Prince Murad. They are buying an emperor.' }
    : { at: 0.2, speaker: SPEAKER.elder, text: 'The qiladar’s munshi talks when the Qasid pay him: saltpetre in the marble carts, grain held off the markets, eleven lakh lent to Prince Murad. They are buying an emperor.' }],
});

/** Close on Arman, from in front and to his left (the loft stands behind Dayaram). */
const seal: Shot = {
  duration: 3.8,
  camera: [
    { t: 0, pos: around(ARMAN_AT, ARMAN_FACING, 1.6, -0.8, ROOF_Y + 1.65), look: around(ARMAN_AT, 0, 0, 0, ROOF_Y + 1.55), fov: 40 },
    { t: 3.8, pos: around(ARMAN_AT, ARMAN_FACING, 1.4, -0.7, ROOF_Y + 1.63), look: around(ARMAN_AT, 0, 0, 0, ROOF_Y + 1.55), fov: 36 },
  ],
  lines: [{ at: 0.2, speaker: SPEAKER.arman, text: 'My father’s seal. On every page — until the month he died.' }],
};

/** Wide over the city toward the fort as the light goes. */
const war: Shot = {
  duration: 3.8,
  fadeOut: 0.6,
  camera: [
    { t: 0, pos: [25.5, 9.4, 37.5], look: [18, 8.2, 31], fov: 50 },
    { t: 3.8, pos: [26.8, 10.6, 38.6], look: [12, 9, 26], fov: 50 },
  ],
  lines: [{ at: 0.2, speaker: SPEAKER.elder, text: 'He came to us that month, wanting out. The war is coming, Arman — and Ghazanfar is next.' }],
};

export function ending(refs: StoryRefs): Scene {
  return { id: 'ending', shots: [seen(refs.ledger), ledgerShot(refs.ledger), seal, war], finish: refs.restorePlayer };
}
