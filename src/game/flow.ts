// The course of the first contract: which step it is at, what is being taught, overheard and remembered, how the qila
// wakes after the kill, and where a fallen man starts again. The mission runs the world; this decides what it means.
// The steps about the clerk have a module of their own (clerkTrail.ts).
import type { Vector3 } from 'three';
import type { Guard } from '../ai/guards';
import { events } from '../core/events';
import type { GameContext, MissionState, Player } from '../core/types';
import { FlowHud } from '../ui/flowHud';
import { Checkpoints, spotFor, type Checkpoint, type Stop } from './checkpoint';
import type { ClerkTrail } from './clerkTrail';
import type { Double } from './double';
import { Eavesdrop } from './eavesdrop';
import { Escape } from './escape';
import type { Optional } from './fortRules';
import { InnerGate } from './innerGate';
import type { Interaction } from './interactions';
import { LEADS, type Lead, type Revealed } from './leads';
import { browserStore, Lessons, type Moment } from './lessons';
import type { Mark } from './overlay';
import { Steps, STEPS, type Step, type StepId } from './objectives';
import { PigeonBasket } from './pigeon';
import type { Portering } from './portering';
import { insideWalls, onTheRoad, PIGEON_BASKET, wayInAt, WAYS_IN, type Place, type WayIn } from './places';
import { Ledgerbook, rows, type Row } from './record';
import { reportFacts, type ReportFacts } from './reportFacts';
import type { Death } from './rouse';
import { Talkers } from './talkers';
import type { Ward } from './ward';
import { WayHome } from './wayHome';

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
  /** The street guards and the garrison: those whom the death rouses. */
  readonly guards: readonly Guard[];
  /** The city's watch hunt him too, but never leave their quarters for the fort. */
  readonly watch: readonly Guard[];
  readonly havildar: Guard;
  /** The men before and behind the inner gate. */
  readonly inner: readonly [Guard, Guard];
  readonly captain: Guard;
  readonly done: ReadonlySet<Optional>;
  /** The opportunities taken so far, in order. */
  readonly performed: () => readonly string[];
  readonly freed: () => boolean;
  readonly toast: (text: string) => void;
  readonly trail: ClerkTrail;
  readonly portering: Portering;
  readonly double: Double;
  readonly ward: Ward;
}

const PORTERS_TALK = LEADS.find((l) => l.reveals === 'clerk')!;
/** What the bird sees. */
const SEEN_FROM_ABOVE: readonly WayIn[] = ['gate', 'drain', 'wall', 'skylight'];
const WAYS_TO_GO: Record<StepId, readonly Exclude<Revealed, 'clerk' | 'court'>[]> = {
  overlook: [], pigeon: [], clerk: [], follow: [], courtyard: [], chase: [], approach: ['gate', 'drain', 'wall', 'skylight', 'key'], enter: ['drain', 'wall', 'skylight', 'key'], // the gate is where the contract points
  cart: [],
  palace: ['skylight', 'key', 'cells'], strike: ['skylight'], hall: [], getOut: [], home: [],
};
/** Suspicion above this ends any overhearing, and any quiet moment. */
const NOTICED = 0.35;
/** A per-frame jump this long is a teleport, not walking, m. */
const LONGEST_STEP = 2;
/** Dayaram's slip is read from this long after the bird has gone, and for this long, s. */
const SLIP = { after: 0.6, seconds: 9, text: 'The gate asks for passes now. Mukund’s clerk writes them. Find the clerk. D.' };

export class Flow {
  readonly book = new Ledgerbook();
  /** Let the bird go: offered on the overlook. */
  readonly interaction: Interaction;
  readonly innerGate: InnerGate;
  private readonly steps = new Steps();
  private readonly lessons = new Lessons(browserStore);
  private readonly checkpoints = new Checkpoints();
  private readonly talkers: Talkers;
  private readonly eavesdrop: Eavesdrop;
  private readonly basket: PigeonBasket;
  private readonly escape: Escape;
  private readonly way: WayHome;
  private readonly hud = new FlowHud();
  private current: Step = STEPS.overlook;
  private flown = false;
  private wasInside = false;
  /** Seconds since the clerk became the thing to find. */
  private slipAge = 0;
  private readonly tally = { walked: 0, roofRun: 0, blendedFor: 0, blocked: false, struck: false };
  private readonly from = { x: NaN, z: NaN };

  constructor(private readonly deps: FlowDeps) {
    this.talkers = new Talkers(deps.ctx, LEADS);
    this.eavesdrop = new Eavesdrop(LEADS, (lead) => this.talking(lead));
    this.basket = new PigeonBasket(deps.ctx.scene);
    this.escape = new Escape({ ...deps, flown: () => this.flown });
    this.innerGate = new InnerGate({ player: deps.player, collision: deps.ctx.collision, guards: deps.inner });
    this.way = new WayHome({
      player: deps.player, guards: [...deps.guards, ...deps.watch], captain: deps.captain, toast: deps.toast,
      open: () => this.escape.waysOut().map((w) => w.id), pass: () => this.facts.pass,
    });
    this.interaction = {
      id: 'pigeon', at: () => PIGEON_BASKET, label: 'Send the pigeon', reach: 2.2, discoverAt: 0,
      available: () => !this.flown, perform: () => this.sendPigeon(),
    };
    events.on('alert', ({ cause }) => { if (cause === 'sight') this.book.seen(); });
    for (const turned of ['parry', 'counter'] as const) events.on(turned, () => { this.tally.blocked = true; });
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
  /** On the loft roof with nobody behind him: the contract is done. */
  get home(): boolean { return this.way.home; }
  /** Arman has heard the word for the inner gate. */
  get word(): boolean { return this.deps.ward.word; }
  /** What the captain, the report and the last page turn on. */
  get facts(): ReportFacts { return reportFacts({ ...this.deps, wayIn: this.book.now.wayIn }); }
  /** How near he is to having lost the hunt, while there is one. */
  get lost(): { share: number; seen: boolean } | null { return this.way.bar; }
  get lastPage(): Row[] { return rows(this.book.now, this.facts); }
  /** Whoever stands about talking. */
  get standing(): readonly Vector3[] { return this.talkers.standing; }
  get objective(): string {
    const { ward, portering, trail } = this.deps;
    return this.innerGate.objective ?? ward.objective(this.current) ?? portering.objective(this.current, this.word)
      ?? trail.objective(this.current, this.talkers.present(PORTERS_TALK));
  }
  get goal(): Step['goal'] {
    if (this.innerGate.talking || this.deps.ward.finding) return null;
    return this.deps.ward.goal(this.current) ?? this.deps.portering.goal(this.current) ?? this.deps.trail.goal(this.current, this.deps.player.position, this.talkers.present(PORTERS_TALK));
  }

  /** Places he knows of and can still use. */
  marks(): Mark[] {
    if (this.innerGate.talking) return [];
    if (this.current.id === 'getOut') {
      const ways = this.escape.waysOut().map(({ id, at }) => ({ id, at, label: WAYS_IN[id].label + (id === this.escape.quiet ? ', quiet' : ''), far: true }));
      return [...ways, ...this.way.marked];
    }
    if (this.current.id === 'home') return [...this.way.marked];
    return WAYS_TO_GO[this.current.id].filter((id) => this.eavesdrop.known.has(id)).flatMap((id): Mark[] => {
      if (id === 'cells') return []; // his own discovery marks the door once he is near
      if (id === 'key') {
        const { x, y, z } = this.deps.havildar.position;
        return this.deps.havildar.hasKey ? [{ id, at: { x, y, z }, label: this.eavesdrop.overheard(id)!.label }] : [];
      }
      return [{ id, ...WAYS_IN[id], ...this.named(id) }];
    });
  }

  /** What he was told about a place names it better than what the bird saw. */
  private named(id: Revealed): { label: string } | undefined {
    const lead = this.eavesdrop.overheard(id);
    return lead && { label: lead.label };
  }

  /** A new attempt from the beginning. Whoever has seen the qila from above before need not climb for it again. */
  begin(): void {
    this.steps.reset();
    this.checkpoints.reset();
    this.eavesdrop.reset();
    this.book.reset();
    this.basket.home = true;
    this.flown = false;
    this.deps.ward.word = false;
    this.escape.reset();
    this.way.reset();
    this.deps.trail.reset();
    this.settle();
    if (this.lessons.knows('overlook')) this.sawFromAbove();
  }

  /** Another attempt from the last checkpoint: what he knew he still knows. */
  resume(checkpoint: Checkpoint): void {
    const { trail } = this.deps;
    this.book.restore(checkpoint.tally);
    this.steps.rewind(checkpoint.step);
    trail.restore(checkpoint.trail);
    this.deps.portering.restore(checkpoint.load);
    // What he has heard he does not forget by falling.
    this.deps.ward.word ||= checkpoint.word;
    for (const lead of LEADS) if (trail.hears(lead) !== undefined) this.eavesdrop.forget(lead);
    this.settle();
    if (checkpoint.state === 'stalk') this.escape.reset();
    else this.escape.resume();
    this.way.restore(checkpoint.captain, checkpoint.step === 'home');
  }

  /** Rai Mukund is dead. */
  killed(death: Omit<Death, 'done'>): void {
    this.escape.killed({ ...death, done: new Set(this.deps.done) });
  }

  /** The end of an attempt, one way or the other. */
  over(): void {
    this.escape.stop();
    this.hud.clear();
  }

  update(dt: number, realDt: number, now: Now): void {
    const { player } = this.deps;
    const at = player.position;
    this.book.pass(realDt);
    this.basket.update(dt);
    this.track(dt, now.blended);
    this.crossWalls(at);
    this.advance(now.state, at);
    this.innerGate.update(dt, this.word && now.state === 'stalk', now.inFight);
    const hunted = this.deps.guards.some((g) => g.aware) || this.deps.watch.some((g) => g.aware);
    const quiet = !hunted && !now.inFight && now.detection < NOTICED;
    const lead = this.eavesdrop.update(dt, { at, unnoticed: quiet && player.gait !== 'run' && now.state === 'stalk' });
    if (lead) this.learn(lead);
    this.talkers.update(dt, this.eavesdrop.hearing, now.inFight ? at : null);
    this.deps.trail.listen(this.eavesdrop.hearing);
    this.checkpoints.update(realDt, this.current.id, quiet && player.mode === 'ground', (label) => this.keep(label, now.state), this.stop());
    this.escape.update(dt, this.current.id === 'home');
    if (now.state === 'escape') this.way.update(dt, { raised: this.escape.drumming, inFight: now.inFight });
    const heard = this.eavesdrop.hearing;
    const { double, trail, portering, ward } = this.deps;
    this.hud.hear(double.saying ?? trail.saying ?? portering.saying ?? this.innerGate.saying ?? ward.saying ?? this.way.saying
      ?? (heard && { who: heard.lead.speakers[heard.line.who].name, text: heard.line.text }));
    // Lessons wait while there is a paper in his hand: the two would lie over each other.
    const lesson = this.showPaper(dt) ? null : this.lessons.update(this.moment(now, hunted));
    this.hud.teach(lesson);
    if (lesson?.id === 'block') this.easeBlows();
  }

  /** "Raise your blade as he swings. Then strike." While he is told so, it is true of whoever swings at him: one counter fells him. */
  private easeBlows(): void {
    for (const { fighter } of this.deps.guards) if (fighter.state === 'windup') fighter.easeForLesson();
  }

  private talking(lead: Lead): boolean {
    const hisTalk = this.deps.trail.hears(lead);
    if (hisTalk !== undefined) return hisTalk && this.talkers.present(lead);
    return lead.reveals === 'cells' ? !this.deps.freed() : this.talkers.present(lead);
  }

  /** Shows Dayaram’s slip or the runner’s letter while either is being read; false with his hands empty. */
  private showPaper(dt: number): boolean {
    this.slipAge += dt;
    // Put away as soon as there is somebody to listen to.
    if (this.eavesdrop.hearing) this.slipAge = Math.max(this.slipAge, SLIP.after + SLIP.seconds);
    const reading = this.current.id === 'clerk' && this.slipAge > SLIP.after && this.slipAge < SLIP.after + SLIP.seconds;
    const text = reading ? SLIP.text : this.deps.trail.chase.note;
    this.hud.note(text);
    return text !== null;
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
    this.lessons.learn('listen');
    // The talk the contract needs is not counted among the leads a sharp ear picked up.
    if (!this.deps.trail.learn(lead)) this.book.overheard();
    this.deps.toast(lead.learned);
  }

  private advance(state: MissionState, at: Place): void {
    const { trail } = this.deps;
    const step = this.steps.update({
      state, at, overlooked: this.flown || this.lessons.knows('overlook'), marked: trail.marked, atCourt: trail.atCourt, hasPass: trail.hasPass, chasing: trail.chase.on,
      sacksSeen: this.deps.ward.sacksSeen, word: this.word, deskDone: this.deps.double.deskDone, markOut: this.deps.double.mark.alive,
    });
    if (step === this.current && this.announced) return;
    this.current = step;
    this.announced = true;
    this.slipAge = 0;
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
      if (player.onRoof && player.freeRunning) this.tally.roofRun += moved;
    }
    this.tally.blendedFor = blended ? this.tally.blendedFor + dt : 0;
  }

  private moment(now: Now, hunted: boolean): Moment {
    const { player } = this.deps;
    return {
      ...this.tally, climbing: player.mode === 'climb', onRoof: player.onRoof, inFight: now.inFight, watched: now.detection > NOTICED, hunted,
      doubted: this.deps.trail.kesho.doubt > NOTICED, overhearing: this.eavesdrop.moreToCome,
      whistleHelps: this.deps.ward.whistleHelps(this.current), whistled: this.deps.ward.whistled,
      creeping: player.gait === 'sneak', fleeing: now.state === 'escape',
      strikeReady: now.strikeReady, opening: now.state === 'stalk' && !this.flown && !onTheRoad(player.position),
    };
  }

  private stop(): Stop | undefined {
    if (this.current.id === 'follow') return { count: this.deps.trail.stops, label: 'Kesho’s last stop' };
    return this.current.id === 'enter' && this.deps.portering.carrying ? { count: 1, label: 'the load' } : undefined;
  }

  private keep(label: string, state: MissionState): Checkpoint {
    const { x, y, z } = this.deps.player.position;
    return {
      step: this.current.id, label, ...spotFor(this.current.id, { at: { x, y, z }, yaw: this.deps.player.yaw }), state: state === 'escape' ? 'escape' : 'stalk',
      performed: [...this.deps.performed()], tally: this.book.now, trail: this.deps.trail.snapshot(), load: this.deps.portering.snapshot(), word: this.word, ...this.deps.double.snapshot(),
      captain: this.way.snapshot(),
    };
  }

  private settle(): void {
    this.escape.stop();
    this.talkers.reset();
    this.innerGate.reset();
    this.hud.clear();
    this.announced = false;
    this.wasInside = insideWalls(this.deps.player.position);
    Object.assign(this.tally, { blendedFor: 0, blocked: false, struck: false });
  }
}
