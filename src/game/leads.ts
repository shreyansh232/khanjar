// What people say when they think nobody is listening. Standing near them unnoticed is enough: the lines play, and one
// of them tells Arman something he can use. Nothing here is needed to finish the contract.
import type { WayIn } from './places';

/** What a lead can mark: a way in, or one of the opportunities of opportunities.ts. */
export type Revealed = WayIn | 'key' | 'cells';

export interface LeadLine { readonly who: number; readonly text: string }

export interface Lead {
  readonly id: string;
  /** The people talking, as they are named in the caption, and where each stands (they face each other). */
  readonly speakers: readonly { readonly name: string; readonly at: readonly [x: number, z: number] }[];
  /** The speakers are people already in the world (the prisoners in their cell), not placed for this. */
  readonly present?: boolean;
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
];
