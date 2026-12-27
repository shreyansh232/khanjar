// Step six of the contract, "Father's word": under a sack Arman walks in with the porters. This says what makes him
// let it fall, has the sentry of the main gate stop him or warn him off, and tells the guards whether he passes.
// The rules themselves are porterRules.ts; the sacks, load.ts.
import { distanceXZ } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import { events } from '../core/events';
import type { GameContext, MissionState, Player } from '../core/types';
import { inputDirection } from '../player/locomotion';
import { FORT_PLAN } from '../world/fortPlan';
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
const BADGES: Record<Porter, string> = {
  porter: 'Porter', straying: 'Porter · keep with the others', crowding: 'Porter · give him room', found: 'Not taken for a porter',
};

export interface LoadCard {
  readonly badge: string;
  /** Something is amiss. */
  readonly alarm: boolean;
  readonly hint: string | null;
}

export interface PorteringState extends LoadState {
  readonly byGate: boolean;
}

export interface PorteringDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  /** The man who stops porters at the main gate. */
  readonly sentry: Guard;
  readonly guards: readonly Guard[];
}

export class Portering {
  private readonly load: Load;
  private readonly gate = new GateTalk();
  private readonly disguise = new Disguise();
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
    events.on('playerHurt', () => { this.hurt = true; });
  }

  /** E over a sack on the ground. */
  get interactions(): readonly Interaction[] { return this.load.interactions; }
  get carrying(): boolean { return this.load.carried; }
  /** What the sentry has just said. */
  get saying(): { who: string; text: string } | null { return this.gate.line === null ? null : { who: 'Sentry', text: this.gate.line }; }

  get card(): LoadCard | null {
    if (!this.load.carried) return null;
    const at = this.deps.player.position;
    const hint = this.hintFor > 0 ? HINT : null;
    if (!insideWalls(at)) return { badge: BADGES.porter, alarm: false, hint };
    if (inPalace(at)) return { badge: 'No porter comes in here', alarm: true, hint };
    if (!this.byGate) return { badge: 'No porter came in this way', alarm: true, hint };
    return { badge: BADGES[this.porter], alarm: this.porter !== 'porter', hint };
  }

  /** True when `guard` sees nothing in him to look at twice. */
  passes(guard: Guard): boolean {
    // The sentry who has told him to keep back gives him his moment to do it.
    return this.passing || (guard === this.deps.sentry && this.gate.waiting);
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
    if (!this.gate.holding) this.load.drop();
  }

  reset(): void {
    this.load.reset();
    this.gate.reset();
    this.disguise.reset();
    this.porter = 'porter';
    this.byGate = this.beenIn = this.passing = this.hurt = false;
    this.wasInside = insideWalls(this.deps.player.position);
    this.aloft = 0;
    this.hintFor = HINT_SECONDS;
    this.deps.player.pace = null;
    this.deps.sentry.address(null);
  }

  snapshot(): PorteringState {
    return { ...this.load.snapshot(), byGate: this.byGate };
  }

  restore(state: PorteringState): void {
    this.reset();
    this.load.restore(state);
    this.byGate = state.byGate;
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
    if (inside && !this.wasInside && this.load.carried && wayInAt(at) === 'gate') this.byGate = true;
    if (!inside) this.byGate = false;
    this.wasInside = inside;
    if (inside && at.x < WARD) this.beenIn = true;
    else if (!inside && gateSpot(at) === 'away') this.beenIn = false;
  }

  private watchGate(dt: number, state: MissionState): void {
    const { player, sentry } = this.deps;
    if (state !== 'stalk' || this.beenIn || !sentry.idle) {
      this.gate.reset();
      sentry.address(null);
      return;
    }
    if (this.gate.update(dt, gateSpot(player.position), this.load.carried) === 'alarm') sentry.alert(player.position);
    sentry.address(this.gate.holding || this.gate.waiting || this.gate.line !== null ? player.position : null);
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
      this.porter = this.disguise.update(dt, offTheWay(at, FORT_PLAN.porterRoute), this.nearestGuard());
    }
    this.passing = counts && this.porter !== 'found';
  }

  private nearestGuard(): number {
    const at = this.deps.player.position;
    let nearest = Infinity;
    for (const g of this.deps.guards) {
      if (g.alive && Math.abs(g.position.y - at.y) < SAME_FLOOR) nearest = Math.min(nearest, distanceXZ(g.position, at));
    }
    return nearest;
  }

  /** The porters' pace; stopped by the sentry, no step past him, though he may back away. */
  private pace(): number {
    if (!this.gate.holding) return CARRY_SPEED;
    const { player, ctx: { input } } = this.deps;
    const { forward, strafe } = input.moveAxes();
    return inputDirection(player.controlYaw, forward, strafe).x < -0.2 ? 0 : CARRY_SPEED;
  }
}
