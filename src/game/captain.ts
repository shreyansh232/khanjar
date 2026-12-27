// Step eleven of the contract: once the drum sounds Zorawar walks from his round to the way out nearest to Arman, stands
// in it and says his piece. Outside the walls he is let loose, to lead the hunt (hunt.ts). He is one of the garrison's
// brutes, fights as one, and is as mortal.
import { distanceXZ, headingTo } from '../ai/geometry';
import type { Station } from '../ai/guardDuty';
import type { Guard } from '../ai/guards';
import { events } from '../core/events';
import { readingSeconds } from '../core/reading';
import type { Player } from '../core/types';
import { captainLine, DOORS, wayToHold } from './captainRules';
import { insideWalls, type WayIn } from './places';

export const CAPTAIN = 'Zorawar';
/** He thinks again about where to stand this often, s. */
const THINKS_EVERY = 1;
/** He turns to watch a man he can see within this, m, and speaks once that near, m. */
const WATCHES = 20;
const HAILS = 14;
/** At his door within this, m. */
const THERE = 1.5;
const CHEST = 1.2;
/** His name rides this far over his feet, m. */
const OVER_HIM = 2.6;

export interface CaptainState {
  readonly alive: boolean;
  /** Where he lies, or stood. */
  readonly at: readonly [x: number, y: number, z: number];
}

export interface CaptainDeps {
  readonly player: Player;
  readonly guard: Guard;
  /** The ways out on the ground that are open to Arman. */
  readonly open: () => readonly WayIn[];
  /** Arman came in by the gate on the pass. */
  readonly pass: () => boolean;
}

export class Captain {
  private way: WayIn | null = null;
  private thinkIn = 0;
  private said = false;
  private left = 0;
  private line = { who: CAPTAIN, text: '' };
  private readonly post: Station = { at: { x: 0, y: 0, z: 0 }, facing: 0 };
  private readonly mark = { id: 'captain', label: `${CAPTAIN}, captain`, far: true, at: { x: 0, y: 0, z: 0 } };
  private sent = false;

  constructor(private readonly deps: CaptainDeps) {}

  get guard(): Guard { return this.deps.guard; }
  get alive(): boolean { return this.deps.guard.alive; }
  /** The way out he is making for or standing in, inside the walls. */
  get making(): WayIn | null { return this.alive ? this.way : null; }
  get saying(): { who: string; text: string } | null { return this.left > 0 ? this.line : null; }

  /** Over his head on screen and on the map, from when he sets out. */
  get marked(): { id: string; label: string; far: boolean; at: { x: number; y: number; z: number } } | null {
    if (!this.sent || !this.alive) return null;
    const { x, y, z } = this.deps.guard.position;
    this.mark.at.x = x;
    this.mark.at.y = y + OVER_HIM;
    this.mark.at.z = z;
    return this.mark;
  }

  /** `out`: the fort knows, and he has set out. */
  update(dt: number, out: boolean): void {
    this.left -= dt;
    if (!out || !this.alive) return;
    this.sent = true;
    const { player, guard } = this.deps;
    this.thinkIn -= dt;
    if (!insideWalls(player.position)) {
      this.way = null;
      guard.hold(null);
    } else if (this.thinkIn <= 0 || !this.way) {
      this.thinkIn = THINKS_EVERY;
      this.way = wayToHold(this.deps.open(), player.position, this.way);
    }
    const distance = distanceXZ(guard.position, player.position);
    const watching = distance < WATCHES && guard.canSee(player.position, CHEST);
    if (this.way) this.stand(this.way, watching);
    if (watching) this.hail(distance);
  }

  reset(): void {
    this.way = null;
    this.sent = this.said = false;
    this.left = this.thinkIn = 0;
    this.deps.guard.hold(null);
  }

  snapshot(): CaptainState {
    const { x, y, z } = this.deps.guard.position;
    return { alive: this.alive, at: [x, y, z] };
  }

  /** The garrison is back at its posts: a captain who was dead lies where he fell. */
  restore({ alive, at }: CaptainState): void {
    this.reset();
    if (alive) return;
    this.deps.guard.position.set(...at);
    this.deps.guard.kill();
  }

  private stand(way: WayIn, watching: boolean): void {
    const door = DOORS[way]!;
    const { player, guard } = this.deps;
    this.post.facing = watching ? headingTo(guard.position, player.position) : door.facing;
    Object.assign(this.post.at, door.at);
    guard.hold(this.post);
  }

  private hail(distance: number): void {
    if (this.said || distance > HAILS) return;
    // Said standing in his door, or over his blade to a man who has come at him: never to one he is running past.
    const atDoor = this.way !== null && distanceXZ(this.deps.guard.position, this.post.at) < THERE;
    if (!atDoor && !this.deps.guard.engaged) return;
    this.said = true;
    this.line = { who: CAPTAIN, text: captainLine(this.deps.pass()) };
    this.left = readingSeconds(this.line.text);
    const { x, y, z } = this.deps.guard.position;
    events.emit('shout', { at: { x, y: y + 1.6, z } });
  }
}
