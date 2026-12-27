// Steps two to five of the contract: learn who writes the passes, follow him to his courtyard without showing him your
// face, hear what he says there, take a pass, and catch the runner who saw it. This decides what Kesho and the runner do and
// what the player is told; kesho.ts moves the clerk, chase.ts the runner.
import { Vector3 } from 'three';
import { distanceXZ, p2 } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import type { QuarryEvent } from '../ai/quarry';
import { events } from '../core/events';
import type { Input } from '../core/input';
import type { GameContext, Player } from '../core/types';
import { FORT_PLAN } from '../world/fortPlan';
import { Chase, type ChaseState } from './chase';
import { SARAI_GATE } from './clerkRoad';
import { CourtRunner } from './courtRunner';
import type { Overheard } from './eavesdrop';
import type { Interaction } from './interactions';
import { Kesho, type KeshoState } from './kesho';
import { PORTERS_AT, type Lead } from './leads';
import { goalOf, type Step, type StepId } from './objectives';

/** Come upon at the gate, he is known from this near, m. */
const KNOWN_FROM = 12;
/** How long he has his say, s. */
const SAY_SECONDS = 3.5;
const PASS_REACH = 1.7;
/** A man struck down brings this many street guards to look, and holds them this long, s. */
const WHO_COMES = 2;
const LOOKING = 60;
/** The steps of which the clerk is the business. */
const HIS: ReadonlySet<StepId> = new Set(['clerk', 'follow', 'courtyard']);
const EYE = 1.6;
/** His marker stands clear above the ring of his doubt, not on it, m. */
const ABOVE_HIS_RING = 2.7;
const OVER_THE_BOY = 2.3;
/** Coming this near the desk without a pass, he finds it empty, m. */
const AT_THE_DESK = 10;
const DESK = p2(FORT_PLAN.daftar.desk);
/** After his pass is lifted, and again as the scene of it ends, E leaves him be this long, s of play. */
const SPARED_SECONDS = 1.5;
/** A press this near him was meant for him, m. */
const BESIDE_HIM = 2;
const STRIKE_KEYS = ['KeyE', 'Mouse0'] as const;
/** This near him nothing need point at him, and his marker would only ride up over the gaze meter, m. */
const WITHIN_REACH = 3;
const FROM = new Vector3();
const TO = new Vector3();

export interface TrailDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  /** Those Kesho walks round. */
  readonly around: readonly { readonly position: Vector3 }[];
  readonly streetGuards: readonly Guard[];
  /** Every guard there is: at arm’s length of one, E is a blade whatever else he is doing. */
  readonly armed: readonly Guard[];
  readonly toast: (text: string) => void;
}

export interface TrailState {
  readonly kesho: KeshoState;
  readonly talked: boolean;
  readonly taken: boolean;
  readonly chase: ChaseState;
}

export class ClerkTrail {
  readonly kesho: Kesho;
  /** E from behind him, or from his body. */
  readonly interaction: Interaction;
  readonly runner: CourtRunner;
  readonly chase: Chase;
  private step: StepId = 'overlook';
  /** The talk in the courtyard has been heard out. */
  private talked = false;
  private taken = false;
  private mourned = false;
  private toldOfDesk = false;
  private spared = 0;
  private said = { line: { who: 'Kesho', text: 'You. Why are you walking in my shadow?' }, left: 0 };
  private readonly spot = { x: 0, y: 0, z: 0 };

  constructor(private readonly deps: TrailDeps) {
    this.kesho = new Kesho(deps.ctx, deps.player, deps.around);
    this.runner = new CourtRunner(deps.ctx);
    this.chase = new Chase(deps.ctx, deps.player, this.runner, deps.toast, deps.armed);
    const { kesho } = this;
    const trail = this;
    this.interaction = {
      id: 'pass', at: () => kesho.position, reach: PASS_REACH, discoverAt: 0,
      get label() { return kesho.alive ? 'Lift the pass' : 'Take the pass'; },
      available: (from) => !trail.taken && (!kesho.alive || (trail.talked && !kesho.aside && kesho.isBehind(from))),
      perform: () => {
        this.taken = true;
        events.emit('sceneCue', { sound: 'cloth', at: kesho.position });
        this.spared = SPARED_SECONDS;
      },
    };
    events.on('cutsceneEnd', ({ scene }) => { if (scene === 'seal') this.spared = SPARED_SECONDS; });
  }

  get hasPass(): boolean { return this.taken; }
  /** Stops of Kesho's road that Arman has stayed with him to, for going on from. */
  get stops(): number { return this.kesho.alive && !this.kesho.lost ? this.kesho.stopsMade : 0; }
  get marked(): boolean { return this.kesho.marked; }
  get atCourt(): boolean { return this.kesho.arrived; }
  /** What he has just said to Arman's face, or null. */
  get saying(): { who: string; text: string } | null { return this.chase.saying ?? (this.said.left > 0 ? this.said.line : null); }

  /** Whether the talk of `lead` can be heard now; undefined for a lead that is not this trail's. */
  hears(lead: Lead): boolean | undefined {
    if (lead.reveals === 'clerk') return this.step === 'clerk';
    if (lead.reveals !== 'court') return undefined;
    return this.atCourt && this.kesho.alive && !this.kesho.aside && !this.talked;
  }

  /** What has just been overheard; false for a lead that is not this trail's. */
  learn(lead: Lead): boolean {
    if (lead.reveals === 'clerk') {
      this.kesho.pointOut();
    } else if (lead.reveals === 'court') {
      this.talked = true;
      this.kesho.counting = true;
      this.runner.leave();
    } else {
      return false;
    }
    return true;
  }

  /** His hands move with his words; unheard, he is the one talking. */
  listen(heard: Overheard | null): void {
    this.kesho.speaking = this.atCourt && !this.talked && (heard?.lead.reveals !== 'court' || heard.line.who === 0);
  }

  /** No blade finds him just now. */
  get sparing(): boolean { return this.spared > 0; }

  /** What E does with what is in Arman’s hand, or null. */
  get prompt(): string | null { return this.chase.reading ? 'Put it away' : null; }

  /**
   * Play only, before anything else reads the keys. While a letter is up E puts it away and does nothing else. Just
   * after the lift a second press of E must not cut the man down: beside him it is taken, and does nothing.
   */
  holdBlade(dt: number, input: Pick<Input, 'consume' | 'wasPressed'>): void {
    if (this.chase.reading) {
      if (input.wasPressed('KeyE')) this.chase.putAway();
      STRIKE_KEYS.forEach((code) => input.consume(code));
      return;
    }
    if (!this.sparing) return;
    this.spared -= dt;
    if (distanceXZ(this.deps.player.position, this.kesho.position) < BESIDE_HIM) STRIKE_KEYS.forEach((code) => input.consume(code));
  }

  /** Every frame, also while a scene plays (`watching` false: nobody is noticed). */
  update(dt: number, step: StepId, watching: boolean, blended: boolean): void {
    this.step = step;
    this.said.left -= dt;
    // With the pass gone from his bag there is nothing left to watch him for.
    this.heed(this.kesho.update(dt, watching && !this.taken, blended));
    this.chase.update(dt, watching);
    if (!watching) return;
    this.startChase();
    if (step === 'clerk' && this.comeUpon()) {
      this.kesho.pointOut();
      this.deps.toast('White coat, red bag. That is Kesho.');
    }
    if (!this.kesho.alive && !this.mourned) this.mourn();
    this.findTheDeskEmpty();
  }

  /** What to do now: the step's own words, unless Kesho has made it something else. */
  objective(step: Step, porters: boolean): string {
    if (!HIS.has(step.id)) return step.text;
    if (!this.kesho.alive) return 'Search Kesho for a pass.';
    if (step.id === 'clerk' && porters) return 'Two porters at the crossing were turned away. Stand by them and listen.';
    if (step.id !== 'clerk' && this.kesho.aside) return 'He is watching you. Get out of his sight.';
    if (step.id === 'follow' && this.kesho.lost) return 'Find Kesho again. He waits further on.';
    if (step.id === 'courtyard' && this.talked) return 'Lift the pass. Come up behind Kesho.';
    return step.text;
  }

  /** Where to look for it. `porters`: they are still at the crossing to be listened to. */
  goal(step: Step, at: { x: number; y: number; z: number }, porters: boolean): Step['goal'] {
    if (step.id === 'chase') return this.mark(this.chase.position.x, this.chase.position.y + OVER_THE_BOY, this.chase.position.z, 'The runner');
    if (!HIS.has(step.id)) return goalOf(step, at);
    const { kesho } = this;
    if (step.id === 'clerk' && kesho.alive) {
      return porters ? this.mark(PORTERS_AT[0], 1.7, PORTERS_AT[1], 'Two porters') : this.mark(SARAI_GATE[0], 1.7, SARAI_GATE[1], 'Sarai gate');
    }
    if (step.id === 'follow' && kesho.lost) return this.mark(kesho.waitsAt[0], 1.7, kesho.waitsAt[1], 'Kesho waits');
    if (kesho.alive && distanceXZ(kesho.position, this.deps.player.position) < WITHIN_REACH) return null;
    const { x, y, z } = kesho.position;
    return this.mark(x, y + (kesho.alive ? ABOVE_HIS_RING : 0.3), z, 'Kesho');
  }

  reset(): void {
    this.talked = this.taken = this.mourned = this.toldOfDesk = false;
    this.said.left = this.spared = 0;
    this.kesho.reset();
    this.runner.reset(false);
    this.chase.reset();
  }

  snapshot(): TrailState {
    return { kesho: this.kesho.snapshot(), talked: this.talked, taken: this.taken, chase: this.chase.snapshot() };
  }

  restore({ kesho, talked, taken, chase }: TrailState): void {
    this.talked = talked;
    this.taken = taken;
    this.mourned = !kesho.alive;
    this.said.left = this.spared = 0;
    this.kesho.restore(kesho);
    this.runner.reset(talked || !kesho.alive);
    this.chase.restore(chase);
    // He had seen it, or was about to: he is on his roof again.
    if (chase.phase === 'running' || (chase.phase === 'waiting' && talked && this.kesho.arrived)) this.runner.takeUp();
  }

  private mark(x: number, y: number, z: number, label: string): Step['goal'] {
    this.spot.x = x;
    this.spot.y = y;
    this.spot.z = z;
    return { at: this.spot, label };
  }

  private heed(event: QuarryEvent): void {
    if (event === 'doubted') this.said.left = SAY_SECONDS;
    if (event === 'lost') this.deps.toast('You have lost him. He was making for the well.');
  }

  /** Arman has got near enough to the man, with nothing between, to know him by his coat and bag. */
  private comeUpon(): boolean {
    const { player, ctx } = this.deps;
    const { position } = this.kesho;
    if (this.kesho.marked || distanceXZ(position, player.position) >= KNOWN_FROM) return false;
    FROM.copy(player.position).y += EYE;
    TO.copy(position).y += EYE;
    return ctx.collision.lineOfSight(FROM, TO);
  }

  /**
   * From his roof the runner sees the pass taken, or Kesho cut down, and is off. A man who fell on the way never came home
   * to him: he goes over the roofs without having seen anything.
   */
  private startChase(): void {
    if (this.chase.begun || !this.runner.up) return;
    if (!this.kesho.arrived) return this.runner.vanish();
    if (this.taken || !this.kesho.alive) this.chase.begin(this.kesho.alive);
  }

  /** Mukund is not at his desk for a man without the pass: say so, or he would look a fault. */
  private findTheDeskEmpty(): void {
    if (this.taken || this.toldOfDesk || distanceXZ(this.deps.player.position, DESK) >= AT_THE_DESK) return;
    this.toldOfDesk = true;
    this.deps.toast('His desk is empty. Come with the clerk’s pass');
  }

  /** Struck down: the nearest street guards come to look, and the runner does not wait to be next. */
  private mourn(): void {
    this.mourned = true;
    this.runner.leave();
    const body = this.kesho.position;
    const near = this.deps.streetGuards.filter((g) => g.alive)
      .sort((a, b) => distanceXZ(a.position, body) - distanceXZ(b.position, body));
    for (const guard of near.slice(0, WHO_COMES)) guard.lure({ x: body.x, y: 0, z: body.z }, LOOKING);
  }
}
