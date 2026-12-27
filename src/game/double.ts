// Step nine of the contract: the man at Mukund's desk is a sherbet-seller in his coat. He paces the room. From
// behind, a blade goes to his throat and he says where the other is; struck down instead, the munshi says it from
// under the desk, and the palace has heard.
import { Vector3 } from 'three';
import type { Bystander } from '../ai/bystander';
import type { Guard } from '../ai/guards';
import { Target, type TargetView } from '../ai/target';
import type { Victim } from '../combat/arena';
import { Armory } from '../combat/armory';
import { events } from '../core/events';
import type { Input } from '../core/input';
import type { GameContext, Player, PlayerAction } from '../core/types';
import { DAFTAR } from '../world/fortPalaceRooms';
import { FORT_PLAN } from '../world/fortPlan';
import { DarkHall } from './darkHall';
import type { Optional } from './fortRules';
import { HoldBodies, type Holding } from './holdBodies';
import { CloseView } from './holdLook';
import { beside, facesHim, HOLD } from './holdPose';
import { HOLD_TALK, type HoldLine, hurried, MOMENTS, saidAt, struckTalk } from './holdTalk';
import type { Interaction } from './interactions';
import { inDarkHall, inPalace } from './places';

/** The waypoints of the round where he stops: the desk and the shelf of scrolls. */
const PAUSE_AT: ReadonlySet<number> = new Set([0, 1]);
export { inTheDark } from './darkHall';
/** Farther than a strike reaches, m: E takes him before it could kill him. */
const REACH = 2.2;
/** Arman is in place, his arm round and the blade up, this long after E, s; and clear of him again this long after. */
const TAKES = 0.3;
const LETS_GO = 0.35;
/** A click this soon after E was meant for the taking, not for his throat, s. */
const UNTIL_A_STRIKE = 1;
/** E again this soon after E does nothing, s; later it hurries the talk on to its next line. */
const UNTIL_HURRIED = 0.7;
/** His hands go up, Arman's eyes go to them and the blade comes down in about this long, s. */
const SHIFT = 0.45;
/** A guard who knows this near breaks the hold, m. */
const DANGER = 9;
/** A move of the mouse this big, counts, takes the view back. */
const MOUSE_TAKES = 6;
/** Every key that would have him do something else while both arms are full: all but pause and restart. */
export const HELD_KEYS = ['KeyE', 'KeyG', 'KeyQ', 'KeyT', 'KeyF', 'KeyV', 'KeyC', 'KeyX', 'Space', 'Mouse0', 'Mouse2'] as const;
const EYES = 1.55;
/** The line that tells where the other sits: blurted out if the hold is broken before it. */
const TELLS = HOLD_TALK[7];

type Phase = 'pacing' | 'held' | 'hiding' | 'dead';

export interface DoubleState {
  /** The man at the desk has been dealt with: let go, or struck down. */
  readonly deskDone: boolean;
  readonly nathuDead: boolean;
  /** Arman has stood in the dark hall with the real one in it, and knows him now. */
  readonly hallEntered: boolean;
}

export interface DoubleDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  /** The fort's men: who may break the hold, and who hear it when he is struck down. */
  readonly guards: readonly Guard[];
  /** Neither under a load nor on top of another man. */
  readonly free: () => boolean;
  readonly munshi: Bystander;
  /** Cuts him down as the combat would, with all that follows from a killing. */
  readonly slay: (victim: Victim) => void;
  readonly toast: (text: string) => void;
  /** The real one, in the dark hall. */
  readonly mukund: Target;
  /** Ghazanfar's letter is in Arman's sash. */
  readonly letter: () => boolean;
  readonly done: ReadonlySet<Optional>;
}

/** After letting him go no strike is offered on him for this long, s. */
const SPARED = 2.5;

/** `value` (0..1) moved `by` toward one or nothing. */
const toward = (value: number, up: boolean, by: number): number => Math.min(1, Math.max(0, value + (up ? by : -by)));

export class Double {
  readonly nathu: Target;
  /** E from behind him, and E at the desk once he has told. */
  readonly interactions: readonly Interaction[];
  /** Step ten: the other Mukund, where he really is. */
  readonly hall: DarkHall;
  private phase: Phase = 'pacing';
  /** Seconds since E, and how far on the talk is. */
  private since = 0;
  private talk = 0;
  /** How far on the hold and each thing seen in it are. */
  private readonly on: Holding = { weight: 0, raised: 0, looking: 0, eased: 0 };
  private facing = 0;
  /** His action has run since we last looked: a blow or an arrow that staggers him ends it, and the hold with it. */
  private inArms = false;
  /** A line that runs on by itself: the last word of the hold, or the munshi's, and how long it has been. */
  private after: { talk: readonly HoldLine[]; time: number } | null = null;
  private watching = true;
  private readonly bodies: HoldBodies;
  private readonly view: CloseView;
  private readonly armory: Armory;

  constructor(private readonly deps: DoubleDeps) {
    const { ctx, player } = deps;
    this.nathu = new Target(ctx, FORT_PLAN.targetRoute, FORT_PLAN.targetRefuge, PAUSE_AT);
    this.bodies = new HoldBodies(player.character.root, this.nathu.character.root);
    this.view = new CloseView(ctx.collision);
    this.armory = new Armory(player.character.root);
    const double = this;
    const take: Interaction = {
      id: 'throat', at: () => double.nathu.position, reach: REACH, discoverAt: 0, label: 'A blade to his throat',
      available: (from) => double.canTake(from),
      perform: () => this.seize(),
    };
    this.hall = new DarkHall({ ...deps, deskDone: () => this.deskDone });
    this.interactions = [take, this.hall.send];
  }

  get holding(): boolean { return this.phase === 'held'; }
  get deskDone(): boolean { return this.phase === 'hiding' || this.phase === 'dead'; }
  get nathuDead(): boolean { return this.phase === 'dead'; }
  get saying(): { who: string; text: string } | null {
    if (this.phase === 'held') return saidAt(this.talk);
    return this.after && saidAt(this.after.time, this.after.talk);
  }

  /** A blade can reach him, unless it is at his throat already, or has only just been taken from it: one E too many is no killing. */
  get victim(): Target | null {
    const justLetGo = this.phase === 'hiding' && this.after !== null && this.after.time < SPARED;
    return this.phase !== 'held' && !justLetGo && this.nathu.alive && this.nathu.present ? this.nathu : null;
  }

  /**
   * Whom to mark as Rai Mukund. Until Arman knows better that is the man at the desk; the real one is marked only when he
   * is out of his hall, for in there a man has his own eyes.
   */
  get mark(): Pick<TargetView, 'position' | 'alive'> {
    const known = (): boolean => this.deskDone || this.hall.entered;
    const whom = (): Target => (known() ? this.deps.mukund : this.nathu);
    return {
      get position() { return whom().position; },
      get alive() { return whom().alive && !(known() && inDarkHall(whom().position)); },
    };
  }

  /** The combat has cut him down. */
  struck(): void {
    if (this.phase === 'dead') return;
    this.phase = 'dead';
    this.nathu.hold(false);
    this.say(struckTalk(this.deps.mukund.alive));
    const [x, z] = DAFTAR.munshiHides;
    this.deps.munshi.repost(x, z, Math.PI, 'kneel');
    const at = this.nathu.position;
    for (const guard of this.deps.guards) {
      if (guard.alive && inPalace(guard.position)) guard.searchAround({ x: at.x, y: 0, z: at.z });
    }
    this.deps.toast('The palace has heard it');
  }

  /** Before anything else reads the keys: in the hold they are for the man in his arm, or for nothing. */
  holdKeys(input: Pick<Input, 'consume' | 'wasPressed' | 'mouseDelta'>): void {
    if (this.phase !== 'held') return;
    const { x, y } = input.mouseDelta();
    if (Math.abs(x) + Math.abs(y) > MOUSE_TAKES) this.watching = false;
    if (input.wasPressed('Mouse0') && this.since > UNTIL_A_STRIKE) {
      this.release(null);
      this.deps.slay(this.nathu);
    } else if (input.wasPressed('KeyE') && this.since > UNTIL_HURRIED) {
      this.talk = hurried(this.talk);
    }
    HELD_KEYS.forEach((code) => input.consume(code));
  }

  /** His round, or his hiding; call with the other actors. */
  walk(dt: number, guards: readonly Guard[], present: boolean): void {
    this.nathu.present = present;
    this.nathu.update(dt, guards, this.deps.player);
  }

  /** After the combat has had its say: the talk, and the hold laid over both bodies and the view. */
  update(dt: number, inFight: boolean): void {
    if (this.after) this.after.time += dt;
    if (this.phase === 'held') this.hold(dt, inFight);
    const held = this.phase === 'held';
    this.on.weight = toward(this.on.weight, held, dt / (held ? TAKES : LETS_GO));
    if (this.on.weight > 0 && this.nathu.alive) {
      this.armory.show('khanjar');
      this.bodies.pose(this.facing, this.on);
    }
    this.view.apply(this.deps.ctx.camera, dt, held && this.watching);
    this.hall.update();
  }

  snapshot(): DoubleState {
    return { deskDone: this.deskDone, nathuDead: this.nathuDead, hallEntered: this.hall.entered };
  }

  reset(): void {
    this.phase = 'pacing';
    this.since = this.talk = 0;
    this.after = null;
    Object.assign(this.on, { weight: 0, raised: 0, looking: 0, eased: 0 });
    this.view.reset();
    this.nathu.reset();
    this.hall.reset();
  }

  /** A checkpoint keeps what became of him; `reset` comes first. */
  restore({ deskDone, nathuDead, hallEntered }: DoubleState): void {
    this.hall.entered = hallEntered;
    if (!deskDone) return;
    const [x, z] = DAFTAR.hides;
    this.nathu.put(x, z, Math.PI);
    if (nathuDead) {
      this.phase = 'dead';
      this.nathu.kill();
    } else {
      this.phase = 'hiding';
      this.cower();
    }
  }

  private canTake(from: { x: number; y: number; z: number }): boolean {
    const { nathu } = this;
    // With Mukund dead there is nothing left to ask him.
    if (!this.deps.mukund.alive || this.phase !== 'pacing' || !nathu.alive || !nathu.present || nathu.fleeing || !this.deps.free()) return false;
    const yaw = nathu.character.root.rotation.y;
    const stand = beside(nathu.position, yaw, HOLD.stands);
    return !facesHim(nathu.position, yaw, from) && !this.deps.ctx.collision.solidAt(stand.x, stand.y + 1, stand.z);
  }

  private seize(): void {
    const { nathu } = this;
    const { player } = this.deps;
    this.phase = 'held';
    this.since = this.talk = 0;
    Object.assign(this.on, { raised: 0, looking: 0, eased: 0 });
    this.watching = true;
    this.inArms = true;
    this.facing = nathu.character.root.rotation.y;
    nathu.hold(true);
    this.view.choose(nathu.position.clone().setY(nathu.position.y + EYES), this.facing);
    player.perform(this.standBehind(), true);
    events.emit('weaponSwitch', { at: { ...nathu.position }, weapon: 'khanjar', drawn: true });
  }

  /** Arman steps in against his back and stays there for as long as he holds him. */
  private standBehind(): PlayerAction {
    const from = this.deps.player.position.clone();
    const to = beside(this.nathu.position, this.facing, HOLD.stands);
    const position = new Vector3();
    let time = 0;
    return {
      update: (dt) => {
        this.inArms = true;
        time += dt;
        position.lerpVectors(from, to, Math.min(1, time / TAKES));
        return { position, face: this.facing, anim: 'idle', done: this.phase !== 'held' };
      },
    };
  }

  private hold(dt: number, inFight: boolean): void {
    this.since += dt;
    this.talk += dt;
    const { talk, on } = this;
    const by = dt / SHIFT;
    on.raised = toward(on.raised, talk >= MOMENTS.hands, by);
    on.looking = toward(on.looking, talk >= MOMENTS.looks && talk < MOMENTS.looksAway, by);
    on.eased = toward(on.eased, talk >= MOMENTS.eases, by);
    const { player, guards } = this.deps;
    const danger = !this.inArms || inFight || player.mode === 'dead'
      || guards.some((g) => g.alive && g.aware && g.position.distanceTo(player.position) < DANGER);
    this.inArms = false;
    if (talk >= MOMENTS.letsGo) this.release(HOLD_TALK.slice(-1));
    // Broken off, he blurts out where the other is as he goes.
    else if (danger) this.release(talk < MOMENTS.eases ? [TELLS] : null);
  }

  /** He goes under the desk, and `said` is heard as he does. */
  private release(said: readonly HoldLine[] | null): void {
    this.phase = 'hiding';
    this.say(said);
    this.nathu.hold(false);
    this.cower();
    events.emit('sceneCue', { sound: 'cloth', at: this.nathu.position });
  }

  private say(talk: readonly HoldLine[] | null): void {
    this.after = talk && { talk, time: 0 };
  }

  private cower(): void {
    this.nathu.send({ to: DAFTAR.hides, stay: Infinity, facing: Math.PI, pose: 'kneel' });
  }
}
