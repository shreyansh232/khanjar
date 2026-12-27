// The first ward, between the gate and the second wall: the forty-first cart. The talk at the well and its word, the
// find in the magazine, what the guards hear, the straw to hide in and the dead to be got out of sight.
import type { Vector3 } from 'three';
import { distanceXZ } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import type { GameContext, MissionState, Player } from '../core/types';
import { Carrying } from './carrying';
import { Hiding } from './hiding';
import type { Optional } from './fortRules';
import type { Interaction } from './interactions';
import { SITTING } from './magazine';
import { Noises } from './noises';
import { STEPS, type Step } from './objectives';
import { inMagazine, MAGAZINE_DOOR, SACKS } from './places';
import { isLive } from './rules';
import { SacksFind } from './sacksFind';
import { WELL, WellTalk } from './wellTalk';

export interface WardDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  /** The fort's men, the magazine's three among them (garrison.ts). */
  readonly guards: readonly Guard[];
  readonly magazine: readonly Guard[];
  /** The two who change over at the well. */
  readonly well: readonly [Guard, Guard];
  readonly done: ReadonlySet<Optional>;
  readonly toast: (text: string) => void;
  /** Under a porter's sack: no getting into hay with it, and no hands for the dead. */
  readonly carrying: () => boolean;
  /** A body put where nobody will find it. */
  readonly hidden: (body: Vector3) => void;
}

/** This near the magazine's door the contract says how to get in, m. */
const BY_THE_DOOR = 9;
const UNDER_A_LOAD = 'No porter goes in here. Put the load down, then get in unseen.';
const PAST_THE_MEN = 'The sacks are by the far wall. Do not let the men in there see you.';
const WORD_AT_THE_WELL = 'The palace is behind the second wall. The men at the well have tonight’s word.';
const TO_THE_WELL = { at: WELL, label: 'The well' };
const TO_THE_SACKS = { at: SACKS, label: 'The sacks' };
/** With a man of theirs this near, E is for the blade, m. */
const BLADE_FIRST = 2.4;

export class Ward {
  /** He has tonight's word, for the inner gate. */
  word = false;
  readonly interactions: readonly Interaction[];
  private readonly noises: Noises;
  private readonly hiding: Hiding;
  private readonly bodies: Carrying;
  private readonly talk: WellTalk;
  private readonly find: SacksFind;
  /** Whether the sacks have been looked into; null until the first frame of an attempt has said. */
  private looked: boolean | null = null;

  constructor(private readonly deps: WardDeps) {
    const { ctx, player, guards, well, carrying } = deps;
    this.noises = new Noises(ctx, player, guards);
    const handsFree = () => !carrying() && !this.bodies.busy && !this.hiding.hidden
      && !guards.some((g) => g.alive && g.position.distanceTo(player.position) < BLADE_FIRST);
    // A dead man lying to hand comes before straw, unless somebody is after Arman: then the straw comes first.
    const hunted = () => guards.some((g) => g.alive && (g.state === 'alert' || g.state === 'search'));
    this.hiding = new Hiding(ctx, player, guards, () => handsFree() && (hunted() || !this.bodies.lies(player.position)));
    this.bodies = new Carrying(ctx, player, guards, () => handsFree() && !(hunted() && this.hiding.near(player.position)), deps.hidden);
    this.talk = new WellTalk(...well);
    this.find = new SacksFind(player);
    this.interactions = [...this.bodies.interactions, ...this.hiding.interactions];
    this.reset();
  }

  get saying(): { who: string; text: string } | null {
    return this.find.saying ?? this.talk.saying ?? this.noises.saying;
  }

  get prompt(): string | null { return this.hiding.prompt ?? this.bodies.prompt; }

  /** He is at the sacks: nothing is pointed out to him meanwhile. */
  get finding(): boolean { return this.deps.done.has('sacks') && !this.sacksSeen; }

  /** The sacks have been looked into, and what he found heard out: the step waits for that, not for the key. */
  get sacksSeen(): boolean { return this.deps.done.has('sacks') && this.looked !== false && !this.find.busy; }

  /** Both his hands are under a dead man's shoulders. */
  get dragging(): boolean { return this.bodies.busy; }

  hides(guard: Guard): boolean {
    // The find takes eight seconds in which he cannot move; nobody looks in on it.
    return this.find.busy || this.hiding.hides(guard);
  }

  /** What the contract says by the magazine and in it, and while the word is still to be heard; null anywhere else. */
  objective(step: Step): string | null {
    if (this.wordToHear(step)) return WORD_AT_THE_WELL;
    if (step.id !== 'cart' || !this.byMagazine) return null;
    return this.deps.carrying() ? UNDER_A_LOAD : PAST_THE_MEN;
  }

  /** Before the men in the magazine, with both hands free: when a whistle is worth knowing about. */
  whistleHelps(step: Step): boolean { return step.id === 'cart' && this.byMagazine && !this.deps.carrying(); }
  get whistled(): boolean { return this.noises.whistled; }

  private get byMagazine(): boolean {
    const at = this.deps.player.position;
    return inMagazine(at) || distanceXZ(at, MAGAZINE_DOOR) < BY_THE_DOOR;
  }

  private wordToHear(step: Step): boolean { return step.id === 'palace' && !this.word && !this.talk.spent; }

  /** Where the step of the forty-first cart points: the magazine's door, then the sacks. */
  goal(step: Step): Step['goal'] {
    if (this.wordToHear(step)) return TO_THE_WELL;
    if (step.id !== 'cart') return null;
    return inMagazine(this.deps.player.position) ? TO_THE_SACKS : STEPS.cart.goal;
  }

  /** Every man back where an attempt finds him. The word is the flow's to keep or forget. */
  reset(): void {
    this.looked = null;
    this.find.stop();
    this.noises.reset();
    this.hiding.reset();
    this.bodies.reset();
    this.talk.reset();
    this.deps.magazine[0].stand(SITTING);
  }

  update(dt: number, state: MissionState, inFight: boolean): void {
    const { player, done, toast } = this.deps;
    const live = isLive(state);
    this.hiding.update(inFight);
    this.bodies.update(inFight);
    this.noises.update(dt, live, this.hiding.voice);
    if (!live) return;
    if (state === 'escape') this.talk.breakUp();
    if (this.talk.update(dt, player.position, this.word) && !this.word) {
      this.word = true;
      toast('You have the word for tonight');
    }
    // Taken up from a checkpoint with the sacks already seen, there is no scene to play again.
    if (this.looked === false && done.has('sacks')) this.find.begin();
    this.looked = done.has('sacks');
    if (inFight) this.find.stop();
    this.find.update(dt);
  }
}
