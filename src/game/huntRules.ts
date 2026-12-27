// The rules of being hunted across the city: how long nobody has seen him, which men make the hunt, where they look once
// the trail is cold and what they call to each other. Pure.
import { distanceXZ } from '../ai/geometry';
import type { Place } from './places';

/** Nobody must have seen him for this long before the loft counts, s. */
export const LOSE_SECONDS = 20;

/** How long he has been out of everyone's sight. */
export class LostClock {
  private for = 0;
  seen = false;

  get unseenFor(): number { return this.for; }
  /** 0 to 1: how near he is to having lost them. */
  get share(): number { return Math.min(1, this.for / LOSE_SECONDS); }
  get lost(): boolean { return this.for >= LOSE_SECONDS; }

  tick(dt: number, seen: boolean): void {
    this.seen = seen;
    this.for = seen ? 0 : this.for + dt;
  }

  restart(): void {
    this.for = 0;
    this.seen = false;
  }
}

export interface Hunter {
  readonly alive: boolean;
  readonly archetype: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
}

/** Men who make the hunt with the captain or without him, and how far off one is still called to it, m. */
const BAND = 4;
const CALLED_FROM = 60;
/** Higher than this a man is on a wall or a roof and stays there, m. */
const ON_THE_GROUND = 2;

const fit = (man: Hunter): boolean => man.alive && man.archetype !== 'archer' && man.position.y < ON_THE_GROUND;

/** The `leader`, while he lives, and the nearest fit men to where Arman was last seen. */
export function bandOf<T extends Hunter>(men: readonly T[], seen: Place, leader: T): T[] {
  const led = leader.alive ? [leader] : [];
  const near = men
    .filter((man) => man !== leader && fit(man) && distanceXZ(man.position, seen) < CALLED_FROM)
    .sort((a, b) => distanceXZ(a.position, seen) - distanceXZ(b.position, seen));
  return [...led, ...near.slice(0, BAND - led.length)];
}

/** A cold search moves outward in rings this far apart, up to this far, m. */
const RING = 5;
const WIDEST = 16;

/** Where man `id` looks on the `leg`th cast of a search round where Arman was last seen: each his own way, farther out. */
export function searchSpot({ x, z }: Place, id: number, leg: number): Place {
  const angle = id * 2.4 + leg * 1.9;
  const reach = Math.min(WIDEST, leg * RING);
  return { x: x + Math.sin(angle) * reach, y: 0, z: z + Math.cos(angle) * reach };
}

/** Between two calls, s: the hunt is heard seldom. A man found again is cried as soon as the last call is out. */
const QUIET = 8;
const FOUND_QUIET = 3;
/** Out of sight this long, they ask; this long, they say what to do next, s. */
const ASK_AFTER = 3;
const COMB_AFTER = 10;

export const CALLS = {
  onRoof: 'There! On the roof!', there: 'There he is!', which: 'Which way did he go?',
  lanes: 'Search the lanes. He cannot fly.', gone: 'He is gone. Allah, he is gone.',
} as const;

export interface Chased { readonly seen: boolean; readonly unseenFor: number; readonly onRoof: boolean; readonly lost: boolean }

/** What the hunters call to each other, one at a time. */
export class Calls {
  /** Seconds since the last call. */
  private since = QUIET;
  private outOfSight = 0;
  private readonly done = new Set<string>();

  /** The call due now, or null. */
  update(dt: number, { seen, unseenFor, onRoof, lost }: Chased): string | null {
    this.since += dt;
    const foundAgain = seen && this.outOfSight >= ASK_AFTER;
    this.outOfSight = unseenFor;
    if (seen) this.done.clear();
    if (lost) return this.once(CALLS.gone, 0);
    if (foundAgain) return this.once(onRoof ? CALLS.onRoof : CALLS.there, FOUND_QUIET);
    if (unseenFor >= COMB_AFTER) return this.once(CALLS.lanes);
    return unseenFor >= ASK_AFTER ? this.once(CALLS.which) : null;
  }

  reset(): void {
    this.since = QUIET;
    this.outOfSight = 0;
    this.done.clear();
  }

  /** `call` unless it has been made since he was last seen, or they have called within `quiet` seconds. */
  private once(call: string, quiet = QUIET): string | null {
    if (this.done.has(call) || this.since < quiet) return null;
    this.done.add(call);
    this.since = 0;
    return call;
  }
}
