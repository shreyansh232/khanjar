// What is seen and done at the inner gate: the man there steps into the gateway and asks the word, Arman gives it on E,
// the view comes down beside the two, and the man stands aside. wordRules.ts says when.
import { MathUtils, Vector3 } from 'three';
import type { Guard } from '../ai/guards';
import type { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Player } from '../core/types';
import { INNER_GATE, INNER_WALL } from '../world/fortLayout';
import type { Interaction } from './interactions';
import { haltHand, NEAR, twoShot } from './twoShot';
import { LET_BY, WordAtGate } from './wordRules';

/** Where he waits for a man, this far out from the wall and within this of the middle of the opening, m. */
const OUT = 1.5;
const OPENING = INNER_GATE.half - 0.7;
/** Given the word, he comes up to this far from the man, so that one picture holds both, m. */
const CLOSE = 1.25;
/** He is at his post, not drawn off somewhere, this near the line of his beat, m. */
const AT_POST = 2.5;
/** He stays stood aside this long after letting a man by, s. */
const ASIDE_FOR = 2.5;
/** The gate believes that Rai-ji sent for him: as long as he walks, nobody stops him before he can be at the desk, s. */
export const WELCOME = 22;

export interface InnerGateDeps {
  readonly player: Player;
  readonly collision: CollisionWorld;
  /** The man before the gate, and the one behind it who takes his word for it. */
  readonly guards: readonly [Guard, Guard];
}

export class InnerGate {
  readonly interaction: Interaction;
  private readonly rules = new WordAtGate();
  private readonly beat: number;
  private readonly stand = { x: INNER_WALL.x1 + OUT, z: 0 };
  private readonly eyes = new Vector3();
  private readonly theirs = new Vector3();
  private readonly hand = new Vector3();
  /** How he comes to the gate this frame. */
  private readonly approach = { known: false, calm: false, away: Infinity, before: false, seen: false };
  /** The view is on the two, and whether it has come in to their faces. */
  private view: 'off' | 'wide' | 'near' = 'off';
  private asideFor = 0;
  /** What is left of that time. */
  private welcome = 0;
  /** The guard is being held by this, and is to be let go of. */
  private held = false;

  constructor(private readonly deps: InnerGateDeps) {
    const [front] = deps.guards;
    this.beat = front.position.x;
    this.interaction = {
      id: 'word', at: () => front.position, label: 'Give the word', reach: 3.2,
      available: () => this.rules.phase === 'hailed', perform: () => this.rules.give(),
    };
  }

  get saying(): { readonly who: string; readonly text: string } | null { return this.rules.line; }
  /** The talk is on: nothing else is to be pointed at. */
  get talking(): boolean { return this.rules.phase === 'saying'; }
  /** He is being asked or answering: E is for the word, not the blade. */
  get asking(): boolean { return this.rules.asking; }

  /** He has just stood aside: one E too many is no killing. */
  spares(who: unknown): boolean {
    const [front] = this.deps.guards;
    return who === front && front.idle && this.rules.phase === 'passed' && this.asideFor > 0;
  }

  /** While he is asked or answering, an E that gave no word is nobody's: the blade must not take the man who is talking. */
  keepBlade(input: Pick<Input, 'consume'>): void {
    if (this.asking) input.consume('KeyE');
  }

  passes(guard: Guard): boolean {
    return (this.deps.guards.includes(guard) && this.rules.waits(this.approach)) || this.welcomed;
  }

  /** What he is to do between the last word and his first step in the palace. */
  get objective(): string | null {
    return this.rules.phase === 'passed' && this.welcome === WELCOME ? 'He stands aside. Go in.' : null;
  }

  private get welcomed(): boolean {
    return this.rules.phase === 'passed' && this.approach.calm && this.welcome > 0 && this.deps.player.position.x < INNER_WALL.x1;
  }

  /** One frame; `known`: he has heard the word, and this is the way in, not the way out. */
  update(dt: number, known: boolean, inFight: boolean): void {
    const { player } = this.deps;
    const [front] = this.deps.guards;
    const free = front.idle && Math.abs(front.position.x - this.beat) < AT_POST;
    const at = player.position;
    const { approach } = this;
    approach.known = known && free;
    // Off the hall's steps, just before the gate, he is in the air for a moment: no reason to turn him away.
    approach.calm = !inFight && (player.mode === 'ground' || player.mode === 'air') && player.gait !== 'run';
    approach.away = Math.hypot(at.x - front.position.x, at.z - front.position.z);
    approach.before = at.x > INNER_WALL.x1 && at.y < 1;
    approach.seen = front.canSee(at, 1.5);
    const was = this.rules.phase;
    this.rules.update(dt, approach);
    const { phase } = this.rules;
    if (was === 'saying' && phase !== 'saying') {
      this.leaveView(phase === 'passed');
      if (phase === 'passed') {
        this.asideFor = ASIDE_FOR;
        this.welcome = WELCOME;
      }
    }
    if (at.x < INNER_WALL.x0) this.welcome -= dt;
    if (!free) return this.release();
    this.asideFor -= dt;
    if (this.asking) this.hold();
    else if (this.asideFor > 0) this.standAside();
    else this.release();
  }

  reset(): void {
    if (this.view !== 'off') this.leaveView(false);
    this.rules.reset();
    this.asideFor = this.welcome = 0;
    this.release();
  }

  private hold(): void {
    const { player } = this.deps;
    const [front] = this.deps.guards;
    const me = player.position;
    if (this.talking) this.watch();
    else {
      this.stand.x = INNER_WALL.x1 + OUT;
      this.stand.z = MathUtils.clamp(me.z * 0.5, -OPENING, OPENING);
    }
    this.eyes.copy(me).y += 1.52;
    const hand = this.rules.halting ? haltHand(front.position, me, this.hand) : null;
    front.address({ face: me, stand: this.stand, eyes: this.eyes, hand });
    this.held = true;
  }

  /** The talk: he comes up to the man, who faces him, and the view comes down beside the two. */
  private watch(): void {
    const { player, collision } = this.deps;
    const [front] = this.deps.guards;
    const me = player.position;
    this.theirs.copy(front.position).y += 1.62;
    player.attending = this.theirs;
    if (this.view === 'off') {
      this.view = 'wide';
      const away = Math.hypot(front.position.x - me.x, front.position.z - me.z);
      const share = Math.min(1, CLOSE / Math.max(away, 1e-3));
      this.stand.x = me.x + (front.position.x - me.x) * share;
      this.stand.z = me.z + (front.position.z - me.z) * share;
      const shot = twoShot(collision, me, this.stand);
      if (shot) player.glance(LET_BY + 0.6, undefined, shot);
    } else if (this.view === 'wide' && this.rules.near) {
      this.view = 'near';
      const shot = twoShot(collision, me, front.position, NEAR);
      if (shot) player.reframe(shot);
    }
  }

  private standAside(): void {
    const [front] = this.deps.guards;
    this.stand.z = (Math.sign(front.position.z) || 1) * (INNER_GATE.half - 0.4);
    front.address({ face: this.deps.player.position, stand: this.stand });
    this.held = true;
  }

  private release(): void {
    if (!this.held) return;
    this.held = false;
    this.deps.guards[0].address(null);
  }

  /** Let by, the view's own time runs out; broken off, it comes back at once. */
  private leaveView(passed: boolean): void {
    this.view = 'off';
    this.deps.player.attending = null;
    if (!passed) this.deps.player.glance(0);
  }
}
