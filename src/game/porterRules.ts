// Under a load a man passes for a porter: inside the qila for as long as he keeps with the others and out from under
// the guards' feet, and at its gate once the sentry has read his pass. A man without one is told to keep back. Pure:
// portering.ts feeds it what is true each frame.
import { closestOnRoute, distanceXZ, type P2 } from '../ai/geometry';
import { GATE } from '../world/fortLayout';
import type { Vec2 } from '../world/layout';
import { type SceneLine, timed } from './sceneLines';

export const PORTER = {
  /** Further than this from the porters' way, or nearer than this to a guard, for longer than `grace` s, he is somebody else. */
  fromWay: 5, fromGuard: 1.5, grace: 2,
  /** He is told of it this far before either, m. */
  warnWay: 3.5, warnGuard: 2.5,
} as const;

/** How well he passes. `straying` and `crowding` are warnings: he still passes. */
export type Porter = 'porter' | 'straying' | 'crowding' | 'found';

export const offTheWay = (at: P2, way: readonly Vec2[]): number => distanceXZ(at, closestOnRoute(way, at));

export class Disguise {
  private over = 0;

  /** `way`: how far he is off the porters' road, and `guard`: how near the nearest guard is, m. */
  update(dt: number, way: number, guard: number): Porter {
    // Found out, he stays so until he is clear of both warnings: one step back does not make a porter of him again.
    const clear = way <= PORTER.warnWay && guard >= PORTER.warnGuard;
    const found = this.over > PORTER.grace;
    if (!(found && !clear)) this.over = way > PORTER.fromWay || guard < PORTER.fromGuard ? this.over + dt : 0;
    if (this.over > PORTER.grace) return 'found';
    // What is running his time out is named before what only threatens to.
    if (guard < PORTER.fromGuard) return 'crowding';
    if (way > PORTER.fromWay) return 'straying';
    if (guard < PORTER.warnGuard) return 'crowding';
    return way > PORTER.warnWay ? 'straying' : 'porter';
  }

  /** What is left of his time to put it right, 0..1. */
  get left(): number {
    return Math.max(0, 1 - this.over / PORTER.grace);
  }

  reset(): void {
    this.over = 0;
  }
}

/** Where he is by the main gate: in the open `mouth` before it, where a man is stopped, or past the sentry in its `passage`. */
export type GateSpot = 'away' | 'near' | 'mouth' | 'passage';

const OUTER_FACE = GATE.x + 2;
const INNER_FACE = GATE.x - 2;
/** The mouth reaches this far out from the gate, and this far either side of its middle, m. */
const MOUTH = { out: 3.4, half: 3.6 } as const;
/** How far out a man walking up to the gate is when he is stopped. */
export const STOPS_AT = OUTER_FACE + MOUTH.out;
/** This far out he has turned his back on it, and higher than this he is not coming in by it, m. */
const TURNED_AWAY = 10;
const GROUND = 1.5;

export function gateSpot({ x, y, z }: { x: number; y: number; z: number }): GateSpot {
  if (y > GROUND) return 'away';
  if (x >= INNER_FACE && x < OUTER_FACE) return Math.abs(z) < GATE.half ? 'passage' : 'away';
  if (x >= OUTER_FACE && x < OUTER_FACE + MOUTH.out && Math.abs(z) < MOUTH.half) return 'mouth';
  return x > OUTER_FACE + TURNED_AWAY ? 'away' : 'near';
}

/** A line of the gate: `onPass`, he reads it with his eyes on the seal; `near`, the view comes in to the two faces. */
interface GateLine extends SceneLine { readonly onPass?: true; readonly near?: true }

/** The scene at the gate, from when the sentry steps out. The lines are the story's. */
export const PASS_TALK = timed<GateLine>(0.9, [
  { who: 'Sentry', text: 'Stop. Your pass.' },
  { who: 'Sentry', text: 'Jafar Beg’s seal … I stood guard at his door for nine years.', onPass: true },
  { who: 'Sentry', text: 'They told us a Rajput killed him. I never believed it.', onPass: true },
  { who: 'Arman', text: 'What do you believe?', onPass: true, near: true },
  { who: 'Sentry', text: 'That his son has his eyes.', pause: 1.5, near: true },
  { who: 'Sentry', text: 'Keep your head down, porter. Go on.', near: true },
]);
export const KEEP_BACK = 'Keep back. No pass, no gate.';

/** He reads from the first line on the seal to the last, then raises his eyes over this long, s. */
const READS = { from: PASS_TALK.find((l) => l.onPass)!.at, to: [...PASS_TALK].reverse().find((l) => l.onPass)!.until, up: 1.3 };
const NEARS = PASS_TALK.find((l) => l.near)!.at;
/** The pass is held up from this moment of the scene, and he is let go a moment into the last line, s. */
const OFFERED = 1.3;
export const LET_GO = PASS_TALK.at(-1)!.at + 1;

/** What is to be seen at this moment of it. */
export interface Beat {
  /** The sentry's hand is out: stop. */
  readonly halt: boolean;
  /** The pass is held up to him. */
  readonly offer: boolean;
  /** Where the sentry looks: 0 down at the pass, 1 up at the man's face. */
  readonly up: number;
  /** The view has come in to the two faces. */
  readonly near: boolean;
}
/** Told to keep back, he has this long in the mouth of the gate to turn round, s. */
const TURN_ROUND = 3;

export class GateTalk {
  /** He may go by: the pass has been read, and he has not put his load down since. */
  passed = false;
  /** The scene has been heard to its end: with another load he is let by without it. */
  heard = false;
  /** Seconds into the reading of the pass; null when none is being read. */
  private reading: number | null = null;
  /** Seconds left to turn round in, once told to keep back; null when not told. */
  private patience: number | null = null;
  private said: { readonly who: string; readonly text: string } | null = null;
  private saidFor = 0;

  /** He is stopped, and waits on the sentry's word. */
  get holding(): boolean { return this.reading !== null && this.reading < LET_GO; }
  /** Told to keep back and not yet gone: the sentry gives him his moment. */
  get waiting(): boolean { return this.patience !== null && this.patience > 0; }
  get line(): { readonly who: string; readonly text: string } | null { return this.saidFor > 0 ? this.said : null; }

  get beat(): Beat | null {
    if (!this.holding) return null;
    const at = this.reading!;
    const up = at < READS.from ? 1 : Math.min(1, Math.max(0, (at - READS.to) / READS.up));
    return { halt: at < READS.from, offer: at >= OFFERED, up, near: at >= NEARS };
  }

  /**
   * One frame by the gate. A load with no pass to show is no better than none: the sentry is never read a seal Arman does
   * not have. 'alarm': told to keep back, he came on.
   */
  update(dt: number, spot: GateSpot, loaded: boolean, hasPass: boolean): 'alarm' | null {
    this.saidFor -= dt;
    const at = spot === 'mouth' || spot === 'passage';
    if (!loaded || !hasPass) {
      this.passed = false;
      this.reading = null;
      return this.keepBack(dt, spot, at);
    }
    this.patience = null;
    if (this.heard) this.passed = true;
    else if (!this.passed) this.read(dt, spot);
    return null;
  }

  /** The scene is broken off and nobody is by the gate; what has been heard stays heard. */
  reset(): void {
    this.passed = false;
    this.reading = this.patience = this.said = null;
    this.saidFor = 0;
  }

  private keepBack(dt: number, spot: GateSpot, at: boolean): 'alarm' | null {
    if (spot === 'away') this.patience = null;
    if (!at) return null;
    if (this.patience === null) {
      this.patience = TURN_ROUND;
      this.say({ who: 'Sentry', text: KEEP_BACK }, TURN_ROUND);
      return null;
    }
    if (this.patience <= 0) return null;
    this.patience = spot === 'passage' ? 0 : this.patience - dt;
    return this.patience <= 0 ? 'alarm' : null;
  }

  /** Walking off from the mouth of the gate breaks it off, and it is begun afresh when he comes again. */
  private read(dt: number, spot: GateSpot): void {
    if (spot !== 'mouth') {
      if (this.reading !== null) this.saidFor = 0;
      this.reading = null;
      return;
    }
    const before = this.reading;
    this.reading = before === null ? 0 : before + dt;
    for (const line of PASS_TALK) {
      if (this.reading >= line.at && (before ?? 0) < line.at) this.say(line, line.until - line.at);
    }
    if (this.reading >= LET_GO) this.passed = this.heard = true;
  }

  private say(line: { readonly who: string; readonly text: string }, seconds: number): void {
    this.said = line;
    this.saidFor = seconds;
  }
}
