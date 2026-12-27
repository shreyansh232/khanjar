// What a guard's ears make of a noise: how far each kind carries, which of those near enough go to look, and how a
// man who has heard goes about it. A wall between halves the reach. Pure: game/noises.ts says what was heard and where.

/** How far each noise carries in the open, m. */
export const CARRY = { running: 7, blade: 6, drop: 5, hardLanding: 10, whistle: 16 } as const;
/** Slower than this his feet are not heard, m/s. */
const RUNNING = 3;
/** Landing speeds, m/s: under the first he is not heard; from the second on he comes down hard. */
const LANDING = { heard: 6, hard: 11.5 };
/** With something solid between, a noise carries this share of its reach. */
const MUFFLED = 0.5;
/** No more than this many go to look at one noise. */
export const LOOKERS = 2;
/** A whistle is soft and meant for one: the nearest goes, and the rest think it was for him. */
export const WHISTLE_LOOKERS = 1;

export const footfallReach = (speed: number): number => (speed >= RUNNING ? CARRY.running : 0);

export function landingReach(speed: number, soft: boolean): number {
  if (soft || speed < LANDING.heard) return 0;
  return speed >= LANDING.hard ? CARRY.hardLanding : CARRY.drop;
}

export interface Point { readonly x: number; readonly y: number; readonly z: number }

/** Those who hear a noise at `at` carrying `reach`, nearest first; `clear`: nothing solid stands between. */
export function hearers<E extends { readonly position: Point }>(
  ears: readonly E[], at: Point, reach: number, clear: (ear: E) => boolean, lookers: number = LOOKERS,
): E[] {
  return ears
    .map((ear) => ({ ear, away: Math.hypot(ear.position.x - at.x, ear.position.y - at.y, ear.position.z - at.z) }))
    .filter(({ ear, away }) => away <= reach * MUFFLED || (away <= reach && clear(ear)))
    .sort((a, b) => a.away - b.away)
    .slice(0, lookers)
    .map(({ ear }) => ear);
}

/** He turns to it for `turn` s, walks there (giving up the walk after `walk`), and looks about for `look`. */
export const INQUIRY = { turn: 0.9, walk: 14, look: 3.5 } as const;
export type InquiryPhase = 'turn' | 'go' | 'look' | 'done';

export class Inquiry {
  phase: InquiryPhase = 'turn';
  private clock = 0;

  /** The noise again, from somewhere else: a man already on his way does not stop to turn. */
  again(): void {
    if (this.phase !== 'turn') this.enter('go');
  }

  /** Moves on by `dt`; `there`: he stands where the noise was, or as near as he can get. */
  step(dt: number, there: boolean): InquiryPhase {
    this.clock += dt;
    if (this.phase === 'turn' && this.clock >= INQUIRY.turn) this.enter('go');
    else if (this.phase === 'go' && (there || this.clock >= INQUIRY.walk)) this.enter('look');
    else if (this.phase === 'look' && this.clock >= INQUIRY.look) this.enter('done');
    return this.phase;
  }

  private enter(phase: InquiryPhase): void {
    this.phase = phase;
    this.clock = 0;
  }
}
