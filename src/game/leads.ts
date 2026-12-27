// What people say when they think nobody is listening. Standing near them unnoticed is enough: the lines play, and one
// of them tells Arman something he can use. The ways into the qila can be gone without; the talk about the clerk and the
// one in his courtyard are the contract itself (clerkTrail.ts).
import type { Vec2 } from '../world/layout';
import { DYE, seedOf } from './cast';
import { COURT } from './clerkRoad';
import type { WayIn } from './places';

/** What a lead can tell of: a way in, one of the opportunities of opportunities.ts, or the clerk and what he says. */
export type Revealed = WayIn | 'key' | 'cells' | 'clerk' | 'court';

/** Where the two porters stand talking, by the corner of the crossing. */
export const PORTERS_AT: Vec2 = [5.3, 2.4];
const PORTER = seedOf({ person: 'man_dhoti', coat: DYE.MADDER });
const BROTHER = seedOf({ person: 'man_dhoti', coat: DYE.TURMERIC });

export interface LeadLine { readonly who: number; readonly text: string }

export interface Lead {
  readonly id: string;
  /**
   * The people talking, as they are named in the caption, and where each stands (they face each other). `seed` says how
   * one of those placed for this must look.
   */
  readonly speakers: readonly { readonly name: string; readonly at: readonly [x: number, z: number]; readonly seed?: number }[];
  /** The speakers are people already in the world (the prisoners in their cell), not placed for this. */
  readonly present?: boolean;
  /** Heard from this far, m, where the usual would not reach every place that overlooks them. */
  readonly earshot?: number;
  readonly lines: readonly LeadLine[];
  /** The line that gives it away, and what it reveals. */
  readonly tells: number;
  readonly reveals: Revealed;
  /** What the player is told he has learned, and what the place is called on his map from then on. */
  readonly learned: string;
  readonly label: string;
}

export const LEADS: readonly Lead[] = [
  {
    id: 'key',
    speakers: [{ name: 'A gunner', at: [-60.6, 13.4] }, { name: 'His friend', at: [-59.5, 14.2] }],
    lines: [
      { who: 0, text: 'Locked out again. All the way round to the gate, at my age.' },
      { who: 1, text: 'Ask the havildar for the postern key.' },
      { who: 0, text: 'He sleeps with it. It hangs on his belt, up on the north wall, all evening long.' },
      { who: 1, text: 'Then ask him nicely.' },
      { who: 0, text: 'He never looks behind him, that one. A man could take it off him like fruit.' },
    ],
    tells: 2, reveals: 'key', learned: 'The havildar on the north wall carries the postern key', label: 'The havildar’s key',
  },
  {
    id: 'drain',
    speakers: [{ name: 'A sweeper', at: [-60.4, -14.2] }, { name: 'A water-carrier', at: [-59.3, -13.3] }],
    lines: [
      { who: 0, text: 'The grating went in the last rains. I told them. I told them twice.' },
      { who: 1, text: 'Which grating?' },
      { who: 0, text: 'The drain, under the south wall. You could walk a goat through it.' },
      { who: 1, text: 'And what did they say?' },
      { who: 0, text: 'That iron is dear this year. Everything goes to the marble.' },
    ],
    tells: 2, reveals: 'drain', learned: 'The drain under the south wall has lost its grating', label: 'The drain, no grating',
  },
  {
    id: 'skylight',
    speakers: [{ name: 'A stone-cutter', at: [-63.2, -6.2] }, { name: 'His boy', at: [-62.2, -5.4] }],
    lines: [
      { who: 0, text: 'Mind the big sheet. That one is for the counting-room roof.' },
      { who: 1, text: 'Why does he want it so soon?' },
      { who: 0, text: 'The old lattice cracked, so we took it out. Rai Mukund writes all day under a hole in the sky.' },
      { who: 1, text: 'And if it rains?' },
      { who: 0, text: 'Then God will have read his accounts.' },
    ],
    tells: 2, reveals: 'skylight', learned: 'The skylight over Mukund’s desk stands open', label: 'The skylight, open',
  },
  {
    id: 'cells',
    speakers: [{ name: 'A prisoner', at: [-82.6, -16.3] }, { name: 'Another', at: [-85, -17.5] }],
    present: true,
    lines: [
      { who: 0, text: 'Eleven days, for asking what was under the marble.' },
      { who: 1, text: 'Keep your voice down.' },
      { who: 0, text: 'Why? If that bar came off I would be in Mathura by morning, and every guard in this yard behind me.' },
      { who: 1, text: 'And I would be in front of you.' },
    ],
    tells: 2, reveals: 'cells', learned: 'Free the prisoners, and the yard will run after them', label: 'The cells',
  },
  {
    id: 'clerk',
    speakers: [
      { name: 'Porter', at: [PORTERS_AT[0] - 0.6, PORTERS_AT[1]], seed: PORTER },
      { name: 'His brother', at: [PORTERS_AT[0] + 0.6, PORTERS_AT[1]], seed: BROTHER },
    ],
    lines: [
      { who: 0, text: 'Thirty years I have carried stone into that fort. Today they turned me back like a thief.' },
      { who: 1, text: 'New orders. Every man who goes in must show a pass from Rai Mukund.' },
      { who: 0, text: 'What is he so afraid of?' },
      { who: 1, text: 'Jafar Beg’s son. They say he is alive, and that he is here.' },
      { who: 0, text: 'And who writes these passes?' },
      { who: 1, text: 'Kesho-ji. White coat, red bag. He is at the sarai gate, drinking sherbet while we stand in the sun.' },
    ],
    tells: 5, reveals: 'clerk', learned: 'Kesho: white coat, red bag, at the sarai gate', label: 'Kesho',
  },
  {
    id: 'court',
    speakers: [{ name: 'Kesho', at: COURT.clerk }, { name: 'The runner', at: COURT.runner }],
    present: true,
    earshot: 8.5,
    lines: [
      { who: 0, text: 'Six passes. Stone, stone, stone, stone, stone … and salt.' },
      { who: 1, text: 'Salt? In a marble cart?' },
      { who: 0, text: 'A mason asked him that. Nobody has seen the mason since.' },
      { who: 1, text: 'They say Jafar Beg’s son has come for Rai-ji.' },
      { who: 0, text: 'Let him come. Rai-ji is ready for him. Here, take him this letter.' },
      { who: 1, text: 'To his desk?' },
      { who: 0, text: 'Not the desk. Not tonight. The great hall … and do not carry a lamp.' },
    ],
    tells: 6, reveals: 'court', learned: 'He is counting his passes, his back to you', label: 'The courtyard',
  },
];
