// Down into the straw. Inside it he is unseen, except by whoever saw him go in; E or a step takes him out again. A man
// who comes to it unawares can be taken from inside: out, and the blade is already on its way.
import { Vector3 } from 'three';
import type { Guard } from '../ai/guards';
import type { ActionStep, GameContext, Player, PlayerAction } from '../core/types';
import { HAY_TO_HIDE_IN } from '../world/fortYard';
import type { Interaction } from './interactions';
import type { Place } from './places';

const IN_SECONDS = 0.45;
const OUT_SECONDS = 0.35;
/** Short enough for the strike asked for as he comes out to be remembered (combat/tuning.ts), s. */
const AT_HIM_SECONDS = 0.2;
/** Out of the heap, he stands this far from the man he takes, and no nearer the heap's edge than this, m. */
const BLADE_ROOM = 1.1;
const CLEAR_OF_STRAW = 0.4;
/** A man this far past the straw's edge can be taken from inside, m. */
const ARMS_REACH = 1.2;
/** So can one this near where he got in: whoever a whistle draws stops there to look, m (errand.ts). */
const AT_MOUTH = 1.5;
/** One who has him in sight this near as he goes in knows where he is, m. */
const SAW_HIM = 14;
/** Keys that would mean something else to a man on his feet. */
const HELD = ['Mouse2', 'Space', 'KeyC', 'KeyF', 'KeyG', 'KeyQ', 'KeyT', 'KeyV'] as const;
/** What takes him out, or takes the man beside the straw. */
const ACT = ['KeyE', 'Mouse0'] as const;

interface Heap { readonly at: Place; readonly half: number }

export class Hiding {
  readonly interactions: readonly Interaction[];
  private heap: Heap | null = null;
  /** Where he got in from, and where whoever comes to look will stand. */
  private readonly mouth = new Vector3();
  private readonly way = { from: new Vector3(), to: new Vector3(), seconds: 0, t: 0 };
  private leaving = false;
  private witnesses: readonly Guard[] = [];
  private victim: Guard | null = null;
  /** Frames the action has run, and the count last seen: a move that takes its place stops them. */
  private ran = 0;
  private seen = 0;

  /** `free`: there is nothing E should do before this. */
  constructor(private readonly ctx: GameContext, private readonly player: Player, private readonly guards: readonly Guard[], free: () => boolean) {
    this.interactions = HAY_TO_HIDE_IN.map(([x, z, w, d], i): Interaction => {
      const heap = { at: { x, y: 0, z }, half: Math.max(w, d) / 2 };
      return {
        id: `hay-${i}`, at: () => heap.at, label: 'Get into the hay', reach: heap.half + 0.8,
        // Never marked: he knows straw when he sees it.
        discoverAt: -1,
        available: () => this.heap === null && free(),
        perform: () => this.enter(heap),
      };
    });
  }

  get hidden(): boolean { return this.heap !== null && !this.leaving; }
  /** Where a sound of his seems to come from. */
  get voice(): Place { return this.hidden ? this.mouth : this.player.position; }
  get prompt(): string | null {
    if (!this.hidden) return null;
    return this.victim ? 'Take him' : 'Get out';
  }

  /** Straw he could get into from `from`. */
  near(from: Vector3): boolean {
    return this.interactions.some((heap) => Math.hypot(heap.at().x - from.x, heap.at().z - from.z) <= heap.reach);
  }

  /** `guard` cannot see him for the straw. */
  hides(guard: Guard): boolean {
    return this.hidden && !this.witnesses.includes(guard);
  }

  reset(): void {
    if (this.heap) this.player.character.root.visible = true;
    this.heap = null;
    this.victim = null;
    this.witnesses = [];
  }

  update(inFight: boolean): void {
    if (!this.heap) return;
    const interrupted = this.ran === this.seen;
    this.seen = this.ran;
    if (interrupted || this.player.mode !== 'action') return this.reset();
    if (this.leaving) return;
    this.player.character.root.visible = false;
    this.victim = this.atHand(this.heap);
    const { input } = this.ctx;
    for (const code of HELD) input.consume(code);
    const { forward, strafe } = input.moveAxes();
    const act = ACT.some((code) => input.wasPressed(code));
    // Left unread for the fight to hear: it is the blow.
    if (act && this.victim) return this.leave(this.beside(this.heap, this.victim), AT_HIM_SECONDS);
    for (const code of ACT) input.consume(code);
    if (inFight || act || (this.way.t >= IN_SECONDS && (forward !== 0 || strafe !== 0))) this.leave(this.mouth, OUT_SECONDS);
  }

  private enter(heap: Heap): void {
    this.witnesses = this.guards.filter((g) => g.inSight && g.position.distanceTo(this.player.position) < SAW_HIM);
    this.mouth.copy(this.player.position);
    this.heap = heap;
    this.leaving = false;
    this.victim = null;
    this.move(new Vector3(heap.at.x, this.player.position.y, heap.at.z), IN_SECONDS);
    if (!this.player.perform(this.action())) this.heap = null;
    this.seen = -1;
  }

  private leave(to: Vector3, seconds: number): void {
    this.leaving = true;
    this.player.character.root.visible = true;
    this.move(to, seconds);
  }

  private move(to: Vector3, seconds: number): void {
    this.way.from.copy(this.player.position);
    this.way.to.copy(to);
    this.way.seconds = seconds;
    this.way.t = 0;
  }

  private action(): PlayerAction {
    const step: ActionStep = { position: new Vector3(), face: 0, anim: 'kneel', done: false };
    const { way } = this;
    return {
      update: (dt) => {
        this.ran++;
        way.t += dt;
        const share = Math.min(1, way.t / way.seconds);
        (step.position as Vector3).lerpVectors(way.from, way.to, share);
        const dx = way.to.x - way.from.x, dz = way.to.z - way.from.z;
        if (Math.hypot(dx, dz) > 0.05) step.face = Math.atan2(dx, dz);
        step.anim = this.leaving ? 'idle' : 'kneel';
        step.done = this.leaving && share >= 1;
        if (step.done) this.heap = null;
        return step;
      },
    };
  }

  /** A man by the straw who does not know he is in it. */
  private atHand({ at, half }: Heap): Guard | null {
    const within = (g: Guard, { x, z }: Place, metres: number) => Math.hypot(g.position.x - x, g.position.z - z) <= metres;
    return this.guards.find((g) => g.alive && !g.aware && Math.abs(g.position.y - this.player.position.y) < 1
      && (within(g, at, half + ARMS_REACH) || within(g, this.mouth, AT_MOUTH))) ?? null;
  }

  /** A blade's length short of him, and clear of the straw. */
  private beside({ at, half }: Heap, guard: Guard): Vector3 {
    const out = new Vector3(guard.position.x - at.x, 0, guard.position.z - at.z);
    out.setLength(Math.max(half + CLEAR_OF_STRAW, out.length() - BLADE_ROOM));
    return out.set(at.x + out.x, this.player.position.y, at.z + out.z);
  }
}
