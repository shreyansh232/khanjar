// Ending (~15.6 s) on the safehouse roof: what the Iron Hand is buying with the coming war — read by Arman
// from Rai Mukund's ledger if he took it, learned from the Qasid's informants if not — and his father's seal.
import type { Scene, Shot, Vec2 } from '../types';
import { around, facingToward, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';

const ROOF_Y = 7;
/** Arman on the reed mat, Dayaram stepping out from the pigeon loft. */
const ARMAN_AT: Vec2 = [19.9, 33.4];
const ELDER_AT: Vec2 = [21.7, 34.4];
const ARMAN_FACING = facingToward(ARMAN_AT, ELDER_AT);
const ELDER_FACING = facingToward(ELDER_AT, ARMAN_AT);

const cast = [
  { id: 'arman', at: ARMAN_AT, y: ROOF_Y, facing: ARMAN_FACING, anims: [{ t: 0, anim: 'idle' as const }] },
  { id: 'elder', role: 'civilian' as const, seed: SEED.elder, at: ELDER_AT, y: ROOF_Y, facing: ELDER_FACING, anims: [{ t: 0, anim: 'talk' as const }] },
];

/** Arman answers differently once he has read the ledger himself. */
const seen = (ledger: boolean): Shot => ({
  duration: 3.6,
  fadeIn: 0.25,
  cast,
  camera: [
    { t: 0, pos: [20.4, 8.6, 29.8], look: [20.8, 8.3, 34], fov: 48 },
    { t: 3.6, pos: [20.6, 8.55, 30.4], look: [20.8, 8.3, 34], fov: 44 },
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

/** Side-on two-shot: both faces in profile, the city behind them. */
const ledgerShot = (read: boolean): Shot => ({
  duration: 4.4,
  camera: [
    { t: 0, pos: around(ARMAN_AT, ARMAN_FACING, 1.0, -3.4, ROOF_Y + 1.7), look: [20.8, ROOF_Y + 1.35, 33.9], fov: 40 },
    { t: 4.4, pos: around(ARMAN_AT, ARMAN_FACING, 1.1, -3.1, ROOF_Y + 1.65), look: [20.8, ROOF_Y + 1.35, 33.9], fov: 37 },
  ],
  lines: [read
    ? { at: 0.2, speaker: SPEAKER.arman, text: 'Saltpetre in the marble carts. Grain held off the markets. Eleven lakh lent to Prince Murad. They are buying an emperor.' }
    : { at: 0.2, speaker: SPEAKER.elder, text: 'The qiladar’s munshi talks when the Qasid pay him: saltpetre in the marble carts, grain held off the markets, eleven lakh lent to Prince Murad. They are buying an emperor.' }],
});

/** Arman alone against the city, from in front and to his left, far enough back to see him and the fort. */
const seal = (read: boolean): Shot => ({
  duration: 3.8,
  camera: [
    { t: 0, pos: around(ARMAN_AT, ARMAN_FACING, 3.4, -1.5, ROOF_Y + 1.5), look: around(ARMAN_AT, 0, 0, 0, ROOF_Y + 1.4), fov: 38 },
    { t: 3.8, pos: around(ARMAN_AT, ARMAN_FACING, 3.1, -1.3, ROOF_Y + 1.5), look: around(ARMAN_AT, 0, 0, 0, ROOF_Y + 1.4), fov: 35 },
  ],
  lines: [read
    ? { at: 0.2, speaker: SPEAKER.arman, text: 'My father’s seal. On every page — until the month he died.' }
    : { at: 0.2, speaker: SPEAKER.arman, text: 'They kept my father’s seal in their accounts. Somewhere there is a page with his name — I will find it.' }],
});

/** Wide over the city toward the fort as the light goes. */
const war: Shot = {
  duration: 3.8,
  fadeOut: 0.6,
  camera: [
    { t: 0, pos: [16.5, 9.6, 36.5], look: [2, 8.8, 28], fov: 50 },
    { t: 3.8, pos: [15.5, 10.6, 37.2], look: [-2, 9.4, 27], fov: 50 },
  ],
  lines: [{ at: 0.2, speaker: SPEAKER.elder, text: 'He came to us that month, wanting out. The war is coming, Arman — and Ghazanfar is next.' }],
};

export function ending(refs: StoryRefs): Scene {
  return { id: 'ending', shots: [seen(refs.ledger), ledgerShot(refs.ledger), seal(refs.ledger), war], finish: refs.restorePlayer };
}
