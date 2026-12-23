// The course of the first contract: which step it is at, what is being taught, overheard and remembered, how the qila
// wakes after the kill, and where a fallen man starts again. The mission runs the world; this decides what it means.
import type { Guard } from '../ai/guards';
import { events } from '../core/events';
import type { GameContext, MissionState, Player } from '../core/types';
import { FlowHud } from '../ui/flowHud';
import { Checkpoints, type Checkpoint } from './checkpoint';
import { Eavesdrop } from './eavesdrop';
import type { Optional } from './fortRules';
import type { Interaction } from './interactions';
import { LEADS, type Lead, type Revealed } from './leads';
import { browserStore, Lessons, type Moment } from './lessons';
import type { Mark } from './overlay';
import { Steps, STEPS, type Step, type StepId } from './objectives';
import { PigeonBasket } from './pigeon';
import { GATE_FRONT, insideWalls, onTheRoad, PIGEON_BASKET, wayInAt, WAYS_IN, type Place, type WayIn } from './places';
import { Ledgerbook } from './record';
import { helped, Rouse, searchesAt, type Death } from './rouse';
import { Talkers } from './talkers';

/** What the mission tells the flow each frame. */
export interface Now {
  readonly state: MissionState;
  readonly blended: boolean;
  readonly detection: number;
  readonly inFight: boolean;
  readonly strikeReady: boolean;
}

export interface FlowDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  readonly guards: readonly Guard[];
  readonly havildar: Guard;
  readonly done: ReadonlySet<Optional>;
  /** The opportunities taken so far, in order. */
  readonly performed: () => readonly string[];
  readonly freed: () => boolean;
  readonly toast: (text: string) => void;
}

/** What the bird sees. */
const SEEN_FROM_ABOVE: readonly WayIn[] = ['gate', 'drain', 'wall', 'skylight'];
const WAYS_TO_GO: Record<StepId, readonly Revealed[]> = {
  overlook: [], approach: ['gate', 'drain', 'wall', 'skylight', 'key'], enter: ['gate', 'drain', 'wall', 'skylight', 'key'],
  palace: ['skylight', 'key', 'cells'], strike: ['skylight'], getOut: ['gate', 'drain'], home: [],
};
/** Every third call of the drum, someone near is told where he was seen: one man first, then more each time. */
const DRUMS_PER_HINT = 3;
const MOST_HINTED = 3;
const HINT_RANGE = 45;
/** Suspicion above this ends any overhearing, and any quiet moment. */
const NOTICED = 0.35;
/** A per-frame jump this long is a teleport, not walking, m. */
const LONGEST_STEP = 2;

export class Flow {
  readonly book = new Ledgerbook();
  /** Let the bird go: offered on the overlook. */
  readonly interaction: Interaction;
  private readonly steps = new Steps();
  private readonly lessons = new Lessons(browserStore);
  private readonly checkpoints = new Checkpoints();
  private readonly talkers: Talkers;
  private readonly eavesdrop: Eavesdrop;
  private readonly basket: PigeonBasket;
  private readonly rouse = new Rouse<Guard>();
  private readonly hud = new FlowHud();
  private current: Step = STEPS.overlook;
  private flown = false;
  private wasInside = false;
  private drums = 0;
  private death: Death | null = null;
  private readonly tally = { walked: 0, roofRun: 0, blendedFor: 0, blocked: false, struck: false };
  private readonly from = { x: NaN, z: NaN };

  constructor(private readonly deps: FlowDeps) {
    this.talkers = new Talkers(deps.ctx, LEADS);
    this.eavesdrop = new Eavesdrop(LEADS, (lead) => (lead.reveals === 'cells' ? !deps.freed() : this.talkers.present(lead)));
    this.basket = new PigeonBasket(deps.ctx.scene);
    this.interaction = {
      id: 'pigeon', at: () => PIGEON_BASKET, label: 'Send the pigeon', reach: 2.2, discoverAt: 0,
      available: () => !this.flown, perform: () => this.sendPigeon(),
    };
    events.on('alert', ({ cause }) => { if (cause === 'sight' && !this.death) this.book.seen(); });
    events.on('parry', () => { this.tally.blocked = true; });
    events.on('kill', ({ victim, how }) => {
      this.book.killed(victim, how);
      this.tally.struck = true;
    });
  }

  get step(): Step { return this.current; }
  get showsMark(): boolean { return Steps.showsMark(this.current); }
  /** The pigeon has flown on this attempt. */
  get overlooked(): boolean { return this.flown; }
  get checkpoint(): Checkpoint | null { return this.checkpoints.latest; }

  /** Places he knows of and can still use. */
  marks(): Mark[] {
    return WAYS_TO_GO[this.current.id].filter((id) => this.eavesdrop.known.has(id)).flatMap((id): Mark[] => {
      if (id === 'cells') return []; // his own discovery marks the door once he is near
      if (id === 'key') {
        const { x, y, z } = this.deps.havildar.position;
        return this.deps.havildar.hasKey ? [{ id, at: { x, y, z }, label: 'The havildar’s key', known: true }] : [];
      }
      return [{ id, ...WAYS_IN[id], known: true }];
    });
  }

  /** A new attempt from the beginning. Whoever has seen the qila from above before need not climb for it again. */
  begin(): void {
    this.steps.reset();
    this.checkpoints.reset();
    this.eavesdrop.reset();
    this.book.reset();
    this.basket.home = true;
    this.flown = false;
    this.death = null;
    this.settle();
    if (this.lessons.knows('overlook')) this.sawFromAbove();
  }

  /** Another attempt from the last checkpoint: what he knew he still knows. */
  resume(checkpoint: Checkpoint): void {
    this.book.restore(checkpoint.tally);
    this.settle();
    if (checkpoint.state === 'stalk') this.death = null;
    else if (this.death) this.wake(this.death);
  }

  /** Rai Mukund is dead. */
  killed(death: Omit<Death, 'done'>): void {
    this.death = { ...death, done: new Set(this.deps.done) };
    this.wake(this.death);
  }

  /** The end of an attempt, one way or the other. */
  over(): void {
    this.rouse.stop();
    this.hud.clear();
  }

  update(dt: number, realDt: number, now: Now): void {
    const { player } = this.deps;
    const at = player.position;
    this.book.pass(realDt);
    this.basket.update(dt);
    this.track(dt, now.blended);
    this.crossWalls(at);
    this.advance({ state: now.state, at, overlooked: this.flown || this.lessons.knows('overlook') });
    const hunted = this.deps.guards.some((g) => g.aware);
    const quiet = !hunted && !now.inFight && now.detection < NOTICED;
    const lead = this.eavesdrop.update(dt, { at, unnoticed: quiet && player.gait !== 'run' && now.state === 'stalk' });
    if (lead) this.learn(lead);
    this.talkers.update(dt, this.eavesdrop.hearing, now.inFight ? at : null);
    this.checkpoints.update(realDt, this.current.id, quiet && player.mode === 'ground', (label) => this.keep(label, now.state));
    this.sound(dt);
    const heard = this.eavesdrop.hearing;
    this.hud.hear(heard && { who: heard.lead.speakers[heard.line.who].name, text: heard.line.text });
    this.hud.teach(this.lessons.update(this.moment(now, hunted)));
  }

  private sendPigeon(): void {
    this.basket.home = false;
    this.flown = true;
    events.emit('sceneCue', { sound: 'wings', at: PIGEON_BASKET });
    this.lessons.learn('overlook');
    this.sawFromAbove();
  }

  private sawFromAbove(): void {
    for (const way of SEEN_FROM_ABOVE) this.eavesdrop.reveal(way);
  }

  private learn(lead: Lead): void {
    this.book.overheard();
    this.deps.toast(lead.learned);
  }

  private advance(facts: { state: MissionState; at: Place; overlooked: boolean }): void {
    const step = this.steps.update(facts);
    if (step === this.current && this.announced) return;
    this.current = step;
    this.announced = true;
    this.hud.announce(step.title);
  }
  private announced = false;

  /** Notes where he crosses the curtain, in and out. */
  private crossWalls(at: Place): void {
    const inside = insideWalls(at);
    if (inside === this.wasInside) return;
    this.wasInside = inside;
    if (inside) this.book.enteredBy(wayInAt(at));
    else this.book.leftBy(wayInAt(at));
  }

  private track(dt: number, blended: boolean): void {
    const { player } = this.deps;
    const moved = Math.hypot(player.position.x - this.from.x, player.position.z - this.from.z);
    this.from.x = player.position.x;
    this.from.z = player.position.z;
    if (moved < LONGEST_STEP) {
      this.tally.walked += moved;
      if (player.onRoof && player.gait === 'run') this.tally.roofRun += moved;
    }
    this.tally.blendedFor = blended ? this.tally.blendedFor + dt : 0;
  }

  private moment(now: Now, hunted: boolean): Moment {
    const { player } = this.deps;
    return {
      ...this.tally, climbing: player.mode === 'climb', onRoof: player.onRoof, inFight: now.inFight, watched: now.detection > NOTICED, hunted,
      strikeReady: now.strikeReady, opening: now.state === 'stalk' && !this.flown && !onTheRoad(player.position),
    };
  }

  private keep(label: string, state: MissionState): Checkpoint {
    const { x, y, z } = this.deps.player.position;
    return {
      step: this.current.id, label, at: { x, y, z }, yaw: this.deps.player.yaw, state: state === 'escape' ? 'escape' : 'stalk',
      performed: [...this.deps.performed()], tally: this.book.now,
    };
  }

  private settle(): void {
    this.rouse.stop();
    this.talkers.reset();
    this.hud.clear();
    this.announced = false;
    this.drums = 0;
    this.wasInside = insideWalls(this.deps.player.position);
    Object.assign(this.tally, { blendedFor: 0, blocked: false, struck: false });
  }

  private wake(death: Death): void {
    const garrison = this.deps.guards.filter((g) => g.alive);
    this.rouse.start(death, garrison, (g) => g.position.x > GATE_FRONT.x - 30 && g.position.x < GATE_FRONT.x + 12);
    const help = helped(death);
    if (help) this.deps.toast(help);
  }

  /** Word goes round: whoever has just heard starts looking; the drum keeps on, and the net draws in, until Arman is home. */
  private sound(dt: number): void {
    const { hearers, drum } = this.rouse.update(dt);
    const { death } = this;
    if (!death) return;
    for (const guard of hearers) {
      if (guard.alive && !guard.aware) this.tell(guard, () => guard.searchAround(searchesAt(death, guard.position)));
    }
    if (!drum) return;
    events.emit('sceneCue', { sound: 'drum', at: { x: GATE_FRONT.x, y: 14, z: 0 } });
    if (++this.drums % DRUMS_PER_HINT !== 0) return;
    const { position } = this.deps.player;
    const distance = (g: Guard): number => Math.hypot(g.position.x - position.x, g.position.z - position.z);
    const lost = this.deps.guards.filter((g) => g.alive && !g.aware && distance(g) < HINT_RANGE).sort((a, b) => distance(a) - distance(b));
    const told = Math.min(MOST_HINTED, this.drums / DRUMS_PER_HINT);
    for (const guard of lost.slice(0, told)) this.tell(guard, () => guard.alert({ ...position }));
  }

  private tell({ position: { x, y, z } }: Guard, act: () => void): void {
    act();
    events.emit('alert', { at: { x, y: y + 1.6, z }, cause: 'shout' });
  }
}
