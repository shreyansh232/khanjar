// Step six of the contract, "Father's word": under a sack Arman walks in with the porters. This says what makes him
// let it fall, has the sentry of the main gate stop him or warn him off, and tells the guards whether he passes.
// The rules themselves are porterRules.ts; the sacks, load.ts.
import { distanceXZ } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import type { Barred } from '../ai/porters';
import { events } from '../core/events';
import type { GameContext, MissionState, Player } from '../core/types';
import { inputDirection } from '../player/locomotion';
import { FORT_PLAN } from '../world/fortPlan';
import { GateMoment } from './gateMoment';
import type { Interaction } from './interactions';
import { Load, type LoadState } from './load';
import type { Step } from './objectives';
import { GATE_FRONT, inPalace, insideWalls, wayInAt } from './places';
import { Disguise, GateTalk, gateSpot, offTheWay, type Porter } from './porterRules';

/** His walk under a sack, the porters' own, m/s. */
const CARRY_SPEED = 1.3;
/** Off his feet longer than this, he has jumped or fallen, s. */
const ALOFT = 0.2;
/** Past this he is in the ward, out of the passage of the gate. */
const WARD = FORT_PLAN.gate.x - 2;
/** A guard this far above or below him is not at his elbow, m. */
const SAME_FLOOR = 2;
/** What is under the porter's badge is said this long after he takes a sack up, s. */
const HINT_SECONDS = 14;
const HINT = 'Walk. Running, jumping, climbing or a fight drops it. E puts it down.';
/** What he is told while there is still time to put it right. */
const WARNINGS = { straying: 'Keep to the porters’ way.', crowding: 'Too near the guard.' } as const;

export interface LoadCard {
  /** He passes for a porter as he stands. */
  readonly porter: boolean;
  /** What is amiss, and the share left of the time to put it right (null: none is running). */
  readonly warning: { readonly text: string; readonly left: number | null } | null;
  readonly hint: string | null;
}

export interface PorteringState extends LoadState {
  readonly byGate: boolean;
  /** The scene at the gate has been heard out. */
  readonly heard: boolean;
}

export interface PorteringDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  /** The man who stops porters at the main gate. */
  readonly sentry: Guard;
  readonly guards: readonly Guard[];
  /** The clerk's pass is in Arman's sash. */
  readonly hasPass: () => boolean;
  /** One of the two at the inner gate, waiting for him to come up and give the word: he may stand close to them. */
  readonly expected: (guard: Guard) => boolean;
}

export class Portering {
  private readonly load: Load;
  private readonly gate = new GateTalk();
  private readonly disguise = new Disguise();
  private readonly moment: GateMoment;
  /** The warning that is up. */
  private warned: string | null = null;
  private porter: Porter = 'porter';
  /** He came in by the gate under a load: inside, that is what makes him a porter. */
  private byGate = false;
  private wasInside = false;
  /** He has been in the ward, and going out by the gate is nobody's business. */
  private beenIn = false;
  private passing = false;
  private aloft = 0;
  private hurt = false;
  private hintFor = 0;

  constructor(private readonly deps: PorteringDeps) {
    this.load = new Load(deps.ctx.scene, deps.ctx.collision, deps.player);
    this.moment = new GateMoment(deps.player, deps.sentry, deps.ctx.collision);
    events.on('playerHurt', () => { this.hurt = true; });
  }

  /** E over a sack on the ground. */
  get interactions(): readonly Interaction[] { return this.load.interactions; }
  get carrying(): boolean { return this.load.carried; }
  /** The sentry has read the pass to the end and let him by. */
  get readAtGate(): boolean { return this.gate.heard; }
  /** What has just been said at the gate. */
  get saying(): { readonly who: string; readonly text: string } | null { return this.gate.line; }

  get card(): LoadCard | null {
    if (!this.load.carried) return null;
    const warning = this.warning();
    const hint = this.hintFor > 0 && !warning && !this.gate.holding ? HINT : null;
    return { porter: !warning || warning.left !== null, warning, hint };
  }

  /** Under a sack no blade answers to E, nor shows a ring round anyone; a click still strikes. */
  get bladeAway(): boolean { return this.load.carried && !this.deps.ctx.input.wasPressed('Mouse0'); }
  /** The sentry is reading the pass, and the view is on the two of them. */
  get staged(): boolean { return this.moment.staged; }
  /** How porters keep off while he walks up to the sentry and is read. */
  get keepClear(): Barred | null { return this.moment.keepClear; }

  /** True when `guard` sees nothing in him to look at twice. */
  passes(guard: Guard): boolean {
    if (guard !== this.deps.sentry) return this.passing;
    // The sentry who has told him to keep back gives him his moment to do it; a load alone does not get by him.
    return this.gate.waiting || (this.passing && this.deps.hasPass());
  }

  /** How he gets to the inner gate with the word, if the fort knows him for a porter; null otherwise. */
  objective(step: Step, word: boolean): string | null {
    if (step.id !== 'palace' || !word || !this.byGate) return null;
    return this.load.carried ? 'Walk up to the inner gate and give the word.' : 'You have the word. Go to the inner gate as a porter, under a load.';
  }

  /** Where the step of the load points: a sack, then the gate. Null on any other step. */
  goal(step: Step): Step['goal'] {
    if (step.id !== 'enter') return null;
    if (this.load.carried) return { at: GATE_FRONT, label: 'The gate' };
    return { at: this.load.nearest(this.deps.player.position), label: 'Take up a load' };
  }

  update(dt: number, state: MissionState, inFight: boolean): void {
    this.load.update(dt);
    this.hintFor = this.load.carried ? this.hintFor - dt : HINT_SECONDS;
    if (this.load.carried && this.letsGo(dt, inFight)) this.load.drop();
    this.hurt = false;
    this.cross();
    this.watchGate(dt, state);
    this.judge(dt);
    this.sound();
    this.deps.player.pace = this.load.carried || this.load.busy ? this.pace() : null;
  }

  /**
   * E is never a blade while a sack is on his shoulder: with nothing else to do with it, it puts the sack down, and
   * under the sentry's eye it does nothing at all. A click still strikes, and drops it.
   */
  putDownOnE(busy: boolean): void {
    const { input } = this.deps.ctx;
    if (busy || !this.load.carried || !input.wasPressed('KeyE')) return;
    input.consume('KeyE');
    if (!this.gate.holding) this.load.putDown();
  }

  reset(): void {
    this.load.reset();
    this.gate.reset();
    this.gate.heard = false;
    this.moment.reset();
    this.disguise.reset();
    this.warned = null;
    this.porter = 'porter';
    this.byGate = this.beenIn = this.passing = this.hurt = false;
    this.wasInside = insideWalls(this.deps.player.position);
    this.aloft = 0;
    this.hintFor = HINT_SECONDS;
    this.deps.player.pace = null;
  }

  snapshot(): PorteringState {
    return { ...this.load.snapshot(), byGate: this.byGate, heard: this.gate.heard };
  }

  restore(state: PorteringState): void {
    this.reset();
    this.load.restore(state);
    this.byGate = state.byGate;
    this.gate.heard = state.heard;
  }

  /** Running, jumping, climbing, any other move of his body, a fight or a blow. */
  private letsGo(dt: number, inFight: boolean): boolean {
    const { player, ctx: { input } } = this.deps;
    const { mode } = player;
    this.aloft = mode === 'air' ? this.aloft + dt : 0;
    if (inFight || this.hurt || mode === 'dead' || mode === 'climb' || (mode === 'action' && !this.load.busy)) return true;
    if (this.aloft > ALOFT || input.wasPressed('Space')) return true;
    const { forward, strafe } = input.moveAxes();
    return (forward !== 0 || strafe !== 0) && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
  }

  /** Notes how he crosses the curtain: only by the gate, and under a load, does the load then count. */
  private cross(): void {
    const at = this.deps.player.position;
    const inside = insideWalls(at);
    if (inside && !this.wasInside && this.load.carried && this.deps.hasPass() && wayInAt(at) === 'gate') this.byGate = true;
    if (!inside) this.byGate = false;
    this.wasInside = inside;
    if (inside && at.x < WARD) this.beenIn = true;
    else if (!inside && gateSpot(at) === 'away') this.beenIn = false;
  }

  private watchGate(dt: number, state: MissionState): void {
    const { player, sentry } = this.deps;
    if (state !== 'stalk' || this.beenIn || !sentry.idle) {
      this.gate.reset();
      this.moment.reset();
      return;
    }
    const hasPass = this.deps.hasPass();
    if (this.gate.update(dt, gateSpot(player.position), this.load.carried, hasPass) === 'alarm') sentry.alert(player.position);
    this.moment.update(dt, this.gate, this.load.carried && hasPass);
  }

  /** What is amiss under the sack, if anything. */
  private warning(): LoadCard['warning'] {
    const at = this.deps.player.position;
    if (!this.load.carried || !insideWalls(at)) return null;
    if (inPalace(at)) return { text: 'No porter comes in here. E puts it down.', left: null };
    if (!this.byGate) return { text: 'No porter came in this way.', left: null };
    if (this.porter === 'porter') return null;
    if (this.porter === 'found') return { text: 'Not taken for a porter.', left: null };
    return { text: WARNINGS[this.porter], left: this.disguise.left };
  }

  /** A guard clears his throat as a warning comes up. */
  private sound(): void {
    const text = this.warning()?.text ?? null;
    if (text && text !== this.warned) events.emit('sceneCue', { sound: 'guard_hmm', at: this.deps.player.position });
    this.warned = text;
  }

  /** Whether he passes this frame: under a load on the maidan always, inside only as a porter keeps. */
  private judge(dt: number): void {
    const at = this.deps.player.position;
    const inside = insideWalls(at);
    const counts = this.load.carried && (!inside || (this.byGate && !inPalace(at)));
    if (!counts || !inside || at.x >= WARD) {
      this.disguise.reset();
      this.porter = 'porter';
    } else {
      this.porter = this.disguise.update(dt, offTheWay(at, FORT_PLAN.porterGround), this.nearestGuard());
    }
    this.passing = counts && this.porter !== 'found';
  }

  private nearestGuard(): number {
    const at = this.deps.player.position;
    let nearest = Infinity;
    for (const g of this.deps.guards) {
      if (g.alive && !this.deps.expected(g) && Math.abs(g.position.y - at.y) < SAME_FLOOR) nearest = Math.min(nearest, distanceXZ(g.position, at));
    }
    return nearest;
  }

  /** The porters' pace; stopped by the sentry, no step past him, though he may back away. */
  private pace(): number {
    // Setting it down, he stands.
    if (this.load.busy) return 0;
    if (!this.gate.holding) return CARRY_SPEED;
    const { player, ctx: { input } } = this.deps;
    const { forward, strafe } = input.moveAxes();
    return inputDirection(player.controlYaw, forward, strafe).x < -0.2 ? 0 : CARRY_SPEED;
  }
}
