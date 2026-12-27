// Step twelve of the contract: the hunt behind him in the city. A few men, the captain at their head, run to where he
// was last seen and comb outward from there once the trail is cold; none of them is ever told where he is. Twenty
// seconds out of every hunter's sight and he has lost them (huntRules.ts).
import { distanceXZ } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import { readingSeconds } from '../core/reading';
import type { Player } from '../core/types';
import { CAPTAIN } from './captain';
import { bandOf, Calls, LostClock, searchSpot, type Chased } from './huntRules';
import { GATE_FRONT, insideWalls, type Place } from './places';

/** The men are given their orders this often, s. */
const ORDERS_EVERY = 0.5;
/** Seen this lately, the trail is warm: they run for it, s. */
const WARM = 2;
/** A man searching farther than this from where he was last seen runs there first, m. */
const FAR = 20;
/** A call is heard from this far, m. */
const EARSHOT = 35;

export interface HuntDeps {
  readonly player: Player;
  /** Every man who may see him: the fort's and the city's. */
  readonly guards: readonly Guard[];
  readonly captain: Guard;
}

export interface HuntNow {
  /** The fort knows he is to be hunted. */
  readonly raised: boolean;
  readonly inFight: boolean;
}

export class Hunt {
  private readonly clock = new LostClock();
  private readonly calls = new Calls();
  private readonly lastSeen = { x: 0, y: 0, z: 0 };
  private band: readonly Guard[] = [];
  private readonly casts = new Map<Guard, number>();
  /** He has been outside the walls since the death, and the men have been sent after him. */
  private out = false;
  private up = false;
  private sighted = false;
  private orderIn = 0;
  private readonly call = { who: '', text: '' };
  private callLeft = 0;
  private readonly meter = { share: 0, seen: false };
  private readonly chased = { seen: false, unseenFor: 0, onRoof: false, lost: false };

  constructor(private readonly deps: HuntDeps) {}

  /** Nobody has seen him long enough for the loft to count. */
  get lost(): boolean { return this.clock.lost; }
  get saying(): { who: string; text: string } | null { return this.callLeft > 0 ? this.call : null; }

  /** The bar on screen: null until he is first out of the walls, and whenever he is inside them. */
  get bar(): { share: number; seen: boolean } | null {
    if (!this.out || insideWalls(this.deps.player.position)) return null;
    this.meter.share = this.clock.share;
    this.meter.seen = this.clock.seen;
    return this.meter;
  }

  update(dt: number, { raised, inFight }: HuntNow): void {
    const { player, guards } = this.deps;
    this.callLeft -= dt;
    const seen = inFight || guards.some((g) => g.seesHim);
    if (seen) this.see(player.position);
    const outside = !insideWalls(player.position);
    // Whatever he did inside, the twenty seconds are counted in the city.
    if (outside && !this.out) {
      this.out = true;
      this.clock.restart();
    }
    this.clock.tick(dt, seen);
    if (outside && !this.up && (raised || seen)) this.sendOut();
    if (!this.up) return;
    this.hear(this.calls.update(dt, this.chase(seen)));
    this.orderIn -= dt;
    if (!outside || this.clock.lost || this.orderIn > 0) return;
    this.orderIn = ORDERS_EVERY;
    if (this.clock.unseenFor < WARM) this.muster();
    for (const man of this.band) this.order(man);
  }

  reset(): void {
    this.out = this.up = this.sighted = false;
    this.band = [];
    this.casts.clear();
    this.clock.restart();
    this.calls.reset();
    this.callLeft = this.orderIn = 0;
  }

  /** The men pour out after him: to where he was last seen, or to the road before the gate if he never was. */
  private sendOut(): void {
    this.up = true;
    if (!this.sighted) Object.assign(this.lastSeen, GATE_FRONT);
    this.muster();
    for (const man of this.band) if (!man.aware) man.alert(this.lastSeen);
    this.orderIn = ORDERS_EVERY;
  }

  private see(at: Place): void {
    this.sighted = true;
    this.lastSeen.x = at.x;
    this.lastSeen.y = at.y;
    this.lastSeen.z = at.z;
  }

  /** How the chase stands, for the calls: one object, filled anew each frame. */
  private chase(seen: boolean): Chased {
    const { chased, clock } = this;
    chased.seen = seen;
    chased.unseenFor = clock.unseenFor;
    chased.onRoof = this.deps.player.onRoof;
    chased.lost = clock.lost;
    return chased;
  }

  private muster(): void {
    this.band = bandOf(this.deps.guards, this.lastSeen, this.deps.captain);
  }

  /** A man who has him in sight or at blade's length needs no telling. */
  private order(man: Guard): void {
    if (!man.alive || man.engaged || man.seesHim) return;
    const far = distanceXZ(man.position, this.lastSeen) > FAR;
    if (this.clock.unseenFor < WARM || (far && man.state === 'search')) {
      if (!man.aware) man.alert(this.lastSeen);
    } else if (man.state === 'patrol') {
      const cast = (this.casts.get(man) ?? -1) + 1;
      this.casts.set(man, cast);
      man.searchAround(searchSpot(this.lastSeen, man.id, cast));
    }
  }

  /** The call is made by the nearest man of the hunt, if Arman is near enough to hear him. */
  private hear(call: string | null): void {
    if (call === null) return;
    const { position } = this.deps.player;
    let nearest: Guard | null = null;
    for (const man of this.band) {
      const near = man.alive && distanceXZ(man.position, position) < EARSHOT;
      if (near && (!nearest || distanceXZ(man.position, position) < distanceXZ(nearest.position, position))) nearest = man;
    }
    if (!nearest) return;
    this.call.who = nearest === this.deps.captain ? CAPTAIN : 'A guard';
    this.call.text = call;
    this.callLeft = readingSeconds(call);
  }
}
