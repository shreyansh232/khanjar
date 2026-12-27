// Two men change over at the well and give the word for tonight. Arman hears it as he goes by: nothing asks him to
// stand still. If he is out of earshot for the word itself they say it once more, when he comes near again.
import type { Post } from '../ai/errand';
import type { Guard } from '../ai/guards';
import type { Place } from './places';
import { Speech, type Spoken } from './speech';

const LINES: readonly Spoken[] = [
  // The relief is still walking up.
  { who: 'First guard', text: 'Halt. The word?', after: 1 },
  { who: 'Second guard', text: 'Marble.' },
  { who: 'First guard', text: 'Marble again? A child could guess it.' },
  { who: 'Second guard', text: 'Then pray no child wants to kill Rai Mukund.' },
];
/** The line that gives the word away. */
const WORD = 1;
/** They begin when he is this near, and he has it if he is this near as it is said, m. */
const BEGIN = 15;
const HEARD = 18;
/** Higher up than this their voices do not reach, m. */
const ABOVE = 9;
const TIMES = 2;
/** Before they say it over, s. */
const AGAIN_AFTER = 6;

const EAST = Math.PI / 2;
export const WELL: Place = { x: -95, y: 0, z: -10.2 };
const WATCH: Post = { at: { x: -96.3, y: 0, z: -10.2 }, face: EAST, deaf: true };
const RELIEF_WAITS: Post = { at: { x: -93.2, y: 0, z: -10.6 }, face: -EAST, deaf: true };
const RELIEF_CLOSE: Post = { at: { x: -94.7, y: 0, z: -10.2 }, face: -EAST, deaf: true };
/** The relief has taken over, and looks out over the south ward. */
const ON_WATCH: Post = { at: RELIEF_CLOSE.at, face: Math.PI };

const atPost = ({ position }: Guard, { at }: Post): boolean => Math.hypot(position.x - at.x, position.z - at.z) < 1;

export class WellTalk {
  private readonly speech = new Speech();
  private told = 0;
  private over = false;
  private talking = false;
  private pause = 0;

  constructor(private readonly watch: Guard, private readonly relief: Guard) {}

  get saying(): Spoken | null { return this.speech.saying; }
  /** They will not say it again. */
  get spent(): boolean { return this.over; }

  reset(): void {
    this.speech.hush();
    this.told = this.pause = 0;
    this.over = this.talking = false;
    this.watch.stand(WATCH);
    this.relief.stand(RELIEF_WAITS);
  }

  /** `knows`: he has the word already. True in the moment he comes by it. */
  update(dt: number, at: Place, knows: boolean): boolean {
    if (this.over) return false;
    const calm = this.watch.idle && this.relief.idle;
    const away = at.y < ABOVE ? Math.hypot(at.x - WELL.x, at.z - WELL.z) : Infinity;
    if (!this.talking) {
      this.pause = Math.max(0, this.pause - dt);
      // Not with one of them still on his way back from somewhere.
      if (calm && this.pause === 0 && away <= BEGIN && atPost(this.watch, WATCH) && atPost(this.relief, RELIEF_WAITS)) this.begin();
      return false;
    }
    if (!calm) {
      this.speech.hush();
      this.talking = false;
      this.relief.stand(RELIEF_WAITS);
      return false;
    }
    const begun = this.speech.update(dt);
    if (!this.speech.busy) this.finish(knows);
    return begun === WORD && away <= HEARD;
  }

  /** Rai Mukund is dead: nobody stands about over a word any more. */
  breakUp(): void {
    if (this.over) return;
    this.speech.hush();
    this.talking = false;
    this.part();
  }

  private begin(): void {
    this.talking = true;
    this.relief.stand(RELIEF_CLOSE);
    this.speech.say(LINES);
  }

  private finish(knows: boolean): void {
    this.talking = false;
    this.told++;
    if (knows || this.told >= TIMES) {
      this.part();
      return;
    }
    this.relief.stand(RELIEF_WAITS);
    this.pause = AGAIN_AFTER;
  }

  /** The one goes on his round, the other has the watch, and both have ears again. */
  private part(): void {
    this.over = true;
    this.watch.stand(null);
    this.relief.stand(ON_WATCH);
  }
}
