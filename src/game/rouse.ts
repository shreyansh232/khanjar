// How the qila wakes once Rai Mukund is dead. Word goes outward from the body: the palace first, then the ward and the
// walls, the bazaar last, with the alarm drum over the gate under all of it. What Arman did on the way in bends it.
// Pure: it says who hears when, and the mission does the rousing.
import type { Optional } from './fortRules';
import { inPalace, type Place } from './places';

/** How fast word travels through the fort, m/s. */
const WORD_SPEED = 7;
/** Mukund died without a sound: word starts when somebody comes on him, or after this long, when he is missed, s. */
const UNHEARD = 18;
/** The men who ran after the prisoners hear it this much later, s. */
const AWAY = 25;
/** The first drum stroke, and the time between two calls, s. */
const DRUM_AFTER = 2.5;
const DRUM_EVERY = 6.5;

export interface Death {
  readonly at: Place;
  /** Killed from above or behind with nobody to see it. */
  readonly unseen: boolean;
  /** At his desk, with only the munshi there. */
  readonly indoors: boolean;
  readonly done: ReadonlySet<Optional>;
}

/** The front of the daftar, where they run when he has gone out by the back. */
const DAFTAR_FRONT: Place = { x: -150, y: 0, z: 12.5 };

export interface Hearer { readonly position: { readonly x: number; readonly z: number } }

/** Seconds after the death at which someone hears of it. `chasing`: he went after the freed prisoners. */
export function hearsAfter(death: Death, who: Hearer, chasing: boolean): number {
  const distance = Math.hypot(who.position.x - death.at.x, who.position.z - death.at.z);
  return (death.unseen ? UNHEARD : 0) + distance / WORD_SPEED + (death.done.has('cells') && chasing ? AWAY : 0);
}

/**
 * Where someone goes to look when he hears. Men in the palace run to the body. Everyone else shuts his own part of the
 * fort: if they all came, whoever leaves by the only doors would have to pass the whole garrison.
 */
export function searchesAt({ at, done }: Death, position: Place): Place {
  if (!inPalace(position)) return { x: position.x, y: position.y, z: position.z };
  return done.has('backDoor') ? DAFTAR_FRONT : at;
}

/** What Arman notices as the alarm goes up: the thing he did earlier, now working for him. */
export function helped({ unseen, indoors, done }: Death): string | null {
  if (done.has('cells')) return 'The gate guards are still out on the road, after the prisoners';
  if (unseen) return indoors ? 'The munshi is under his desk, and will be for some time' : 'Nobody saw. They have not found him yet';
  if (done.has('backDoor')) return 'They are running to the front of the daftar. The back door stands open';
  if (done.has('key')) return 'The postern is unlocked, and nobody has thought of it';
  return null;
}

/** Counts from the death and hands over each hearer when his moment comes. */
export class Rouse<T extends Hearer> {
  private waiting: { who: T; at: number }[] = [];
  private clock = 0;
  private drumAt = Infinity;
  /** How long nobody knows, s. */
  private quiet = 0;

  start(death: Death, hearers: readonly T[], chasing: (who: T) => boolean): void {
    this.clock = 0;
    this.quiet = death.unseen ? UNHEARD : 0;
    this.waiting = hearers.map((who) => ({ who, at: hearsAfter(death, who, chasing(who)) })).sort((a, b) => a.at - b.at);
    this.drumAt = DRUM_AFTER + this.quiet;
  }

  /** Who hears of it in this step, and whether the drum sounds. */
  update(dt: number): { hearers: T[]; drum: boolean } {
    if (this.drumAt === Infinity) return { hearers: [], drum: false };
    this.clock += dt;
    const hearers: T[] = [];
    while (this.waiting.length && this.waiting[0].at <= this.clock) hearers.push(this.waiting.shift()!.who);
    const drum = this.clock >= this.drumAt;
    if (drum) this.drumAt += DRUM_EVERY;
    return { hearers, drum };
  }

  /** Somebody has come on the body: whatever was left of the quiet is over. */
  found(): void {
    this.clock = Math.max(this.clock, this.quiet);
  }

  stop(): void {
    this.waiting = [];
    this.drumAt = Infinity;
  }
}
