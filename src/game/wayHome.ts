// The end of the contract, from the death to the loft: the captain in the way out (captain.ts), the hunt in the city
// (hunt.ts), and whether the loft counts yet.
import type { Guard } from '../ai/guards';
import type { Player } from '../core/types';
import { Captain, CAPTAIN, type CaptainState } from './captain';
import { wayName } from './captainRules';
import { Hunt } from './hunt';
import type { Mark } from './overlay';
import type { WayIn } from './places';
import { onSafehouseRoof } from './rules';

export interface WayHomeDeps {
  readonly player: Player;
  /** Every man who may see him: the fort's and the city's. */
  readonly guards: readonly Guard[];
  readonly captain: Guard;
  readonly open: () => readonly WayIn[];
  readonly pass: () => boolean;
  readonly toast: (text: string) => void;
}

/** Word that the captain has set out follows the drum by this much, so that it has the screen to itself, s. */
const TOLD_AFTER = 3.5;

export interface Alarm {
  /** The drum has sounded. */
  readonly raised: boolean;
  readonly inFight: boolean;
}

export class WayHome {
  private readonly captain: Captain;
  private readonly hunt: Hunt;
  private readonly marks: Mark[] = [];
  /** Said once each time: that the loft does not count yet, and that he has shaken them off. */
  private told = false;
  private shaken = false;
  /** Seconds the captain has been on his way. */
  private outFor = 0;
  /** Gone on from outside the walls: the fort knows already. */
  private known = false;

  constructor(private readonly deps: WayHomeDeps) {
    this.captain = new Captain({ player: deps.player, guard: deps.captain, open: deps.open, pass: deps.pass });
    this.hunt = new Hunt(deps);
  }

  /** On the loft roof with nobody behind him. */
  get home(): boolean { return this.hunt.lost && onSafehouseRoof(this.deps.player.position); }
  get saying(): { who: string; text: string } | null { return this.captain.saying ?? this.hunt.saying; }
  get bar(): { share: number; seen: boolean } | null { return this.hunt.bar; }

  /** The captain's name over his head, or nothing. */
  get marked(): readonly Mark[] {
    this.marks.length = 0;
    const captain = this.captain.marked;
    if (captain) this.marks.push(captain);
    return this.marks;
  }

  /** While the contract is on its way out. */
  update(dt: number, { raised, inFight }: Alarm): void {
    this.captain.update(dt, raised || this.known);
    this.hunt.update(dt, { raised: raised || this.known, inFight });
    this.tellOfCaptain(dt);
    this.tell();
  }

  reset(): void {
    this.captain.reset();
    this.hunt.reset();
    this.told = this.shaken = this.known = false;
    this.outFor = 0;
  }

  snapshot(): CaptainState {
    return this.captain.snapshot();
  }

  /** `outside`: he goes on from beyond the walls, and the hunt is up at once. */
  restore(captain: CaptainState, outside: boolean): void {
    this.reset();
    this.captain.restore(captain);
    this.known = outside;
  }

  private tellOfCaptain(dt: number): void {
    const way = this.captain.making;
    if (!way || this.outFor > TOLD_AFTER) return;
    this.outFor += dt;
    if (this.outFor > TOLD_AFTER) this.deps.toast(`${CAPTAIN}, captain of the gate, makes for ${wayName(way)}`);
  }

  private tell(): void {
    const { player, toast } = this.deps;
    const waiting = !this.hunt.lost && onSafehouseRoof(player.position);
    if (waiting && !this.told) toast('Not yet. Do not lead them home.');
    this.told = waiting;
    const lost = this.hunt.lost && this.hunt.bar !== null;
    if (lost && !this.shaken) toast('You have lost them. Go home.');
    this.shaken = lost;
  }
}
