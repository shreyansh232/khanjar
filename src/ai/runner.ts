// The runner on his road over the roofs with a man behind him: his pace by how far back the man is, where he stumbles,
// and where he is through every leap and over every wall. Pure: game/chase.ts moves the figure.
import { VAULT_CLIPS, type VaultClip } from '../characters/motion/vaultClips';
import type { VaultAnim } from '../core/types';
import { courseOver, heightAt, momentOver, OVER, type Course } from '../player/jumpOver';
import { PARKOUR } from '../player/parkour';
import { headingTo } from './geometry';

export interface Leg {
  /** Where the leg ends: it begins where the one before it did. */
  readonly to: readonly [x: number, y: number, z: number];
  /** How he gets there; he runs it unless this says otherwise. */
  readonly by?: 'leap' | 'vault';
  /** For a vault: the near and far side of the wall, m along the leg, and its top over the floor he leaves. */
  readonly over?: { readonly near: number; readonly far: number; readonly top: number };
}

export const RUNNER = {
  /** His pace, and the one he finds when first caught up with, m/s, s and m. */
  pace: 4.8, burst: 5.3, burstSeconds: 2, burstWithin: 4,
  /** This far ahead he eases; this far ahead he stops to get his breath, and is never as quick again, m and m/s. */
  farAhead: 13, slow: 3.6, spentAhead: 16, spent: 2,
  /** This far ahead he has shaken his man off and goes on his way; before he has run `fresh` m nothing winds him. */
  lostAhead: 40, fresh: 40,
  /** Far ahead, he catches his foot at an edge and looks back for his man: briefly, or for longer when spent, s. */
  stumble: 0.9, breather: 2.2,
  /** A drop of more than this ends in a roll, this long and this fast, m, s, m/s. */
  rollFrom: 2.5, rollSeconds: 0.6, rollPace: 3,
  /** Gravity; how far over the higher end a leap goes; how fast he steps off a long drop, m/s², m, m/s. */
  gravity: 20, leapRise: 0.5, stepOff: 2,
  /** Going back, he stops short of a leap that would have to take him higher than this, m. */
  mostRise: 1.2,
} as const;

export type RunnerMove = 'run' | 'leap' | 'vault' | 'stumble' | 'roll' | 'there';
export type RunnerEvent = 'stumbled' | 'landed' | 'arrived' | null;
type Point = readonly [x: number, y: number, z: number];

export class Runner {
  readonly position = { x: 0, y: 0, z: 0 };
  heading = 0;
  move: RunnerMove = 'run';
  /** The captured vault the wall asks for, with a hand on a high one, and the moment of it that goes with where he is, s. */
  vaultAnim: VaultAnim = 'vaultHandR';
  moment = 0;
  /** How far he has run from where he started, m. */
  covered = 0;
  /** How hard he last came down, m/s. */
  impact = 0;
  private index = 0;
  /** Metres done of a leg he runs; seconds done of a leap or a vault. */
  private done = 0;
  private length = 0;
  private seconds = 0;
  private rise = 0;
  private course: Course | null = null;
  private clip: VaultClip = VAULT_CLIPS.Vault_R;
  private from: Point;
  private stumbling = 0;
  private stumbledAt = -1;
  private rolling = 0;
  private bursting = 0;
  private burst = false;
  /** He has been far enough ahead to stop for breath: what is left in him is the slower pace. */
  private winded = false;

  constructor(private readonly road: readonly Leg[], private readonly start: Point) {
    this.from = start;
    this.reset();
  }

  /** He is between two footholds. */
  get airborne(): boolean { return this.move === 'leap' || this.move === 'vault'; }

  reset(): void {
    this.index = this.covered = this.stumbling = this.rolling = this.bursting = 0;
    this.stumbledAt = -1;
    this.burst = this.winded = false;
    this.from = this.start;
    [this.position.x, this.position.y, this.position.z] = this.start;
    this.enter();
  }

  /** A road from where he is back the way he came, as far as he can jump. */
  wayBack(): Runner {
    const { x, y, z } = this.position;
    const legs: Leg[] = [];
    // Back to the start of the leg he is on, then over each one he has done.
    if (this.move !== 'there') legs.push({ to: this.from });
    for (let i = this.index - 1; i >= 0; i--) {
      const leg = this.road[i];
      const start = i === 0 ? this.start : this.road[i - 1].to;
      if (leg.by && start[1] - leg.to[1] > RUNNER.mostRise) break;
      legs.push(turnedRound(leg, start));
    }
    return new Runner(legs, [x, y, z]);
  }

  /** One frame. `gap`: how far behind him his man is, m. */
  step(dt: number, gap: number): RunnerEvent {
    if (this.move === 'there') return null;
    this.bursting = Math.max(0, this.bursting - dt);
    if (!this.burst && gap < RUNNER.burstWithin) {
      this.burst = true;
      this.bursting = RUNNER.burstSeconds;
    }
    if (this.move === 'stumble') {
      this.stumbling -= dt;
      if (this.stumbling <= 0) this.enter();
      return null;
    }
    const leg = this.road[this.index];
    const watched = gap > RUNNER.farAhead && gap <= RUNNER.lostAhead;
    if (leg.by && this.done === 0 && watched && this.stumbledAt !== this.index) {
      this.stumbledAt = this.index;
      this.stumbling = gap > RUNNER.spentAhead ? RUNNER.breather : RUNNER.stumble;
      this.move = 'stumble';
      return 'stumbled';
    }
    return leg.by ? this.fly(dt, leg) : this.run(dt, leg, this.paceAt(gap));
  }

  private paceAt(gap: number): number {
    if (this.rolling > 0) return RUNNER.rollPace;
    if (gap > RUNNER.lostAhead) return RUNNER.slow;
    if (gap > RUNNER.spentAhead) {
      this.winded ||= this.covered > RUNNER.fresh;
      return RUNNER.spent;
    }
    if (gap > RUNNER.farAhead || this.winded) return RUNNER.slow;
    return this.bursting > 0 ? RUNNER.burst : RUNNER.pace;
  }

  private run(dt: number, leg: Leg, pace: number): RunnerEvent {
    this.rolling = Math.max(0, this.rolling - dt);
    this.move = this.rolling > 0 ? 'roll' : 'run';
    const step = Math.min(pace * dt, this.length - this.done);
    this.done += step;
    this.covered += step;
    this.place(leg, this.length > 0 ? this.done / this.length : 1);
    return this.done >= this.length ? this.next() : null;
  }

  private fly(dt: number, leg: Leg): RunnerEvent {
    this.done = Math.min(this.seconds, this.done + dt);
    const share = this.done / this.seconds;
    this.place(leg, share);
    if (this.course) {
      const along = share * this.length;
      this.position.y += heightAt(this.course, along);
      this.moment = momentOver(this.clip, this.course, along);
    } else {
      this.position.y = this.from[1] + this.rise * this.done - (RUNNER.gravity * this.done ** 2) / 2;
    }
    if (share < 1) return null;
    this.covered += this.length;
    this.impact = this.course ? 0 : RUNNER.gravity * this.seconds - this.rise;
    if (this.from[1] - leg.to[1] > RUNNER.rollFrom) this.rolling = RUNNER.rollSeconds;
    this.position.y = leg.to[1];
    return this.next() ?? 'landed';
  }

  private place(leg: Leg, share: number): void {
    const [x0, y0, z0] = this.from;
    const [x1, y1, z1] = leg.to;
    this.position.x = x0 + (x1 - x0) * share;
    this.position.y = y0 + (y1 - y0) * share;
    this.position.z = z0 + (z1 - z0) * share;
  }

  private next(): RunnerEvent {
    this.from = this.road[this.index].to;
    this.index++;
    if (this.index < this.road.length) {
      this.enter();
      return null;
    }
    this.move = 'there';
    return 'arrived';
  }

  /** Takes up the leg he is at. */
  private enter(): void {
    const leg = this.road[this.index];
    const [x0, y0, z0] = this.from;
    const [x1, y1, z1] = leg.to;
    this.done = 0;
    this.length = Math.hypot(x1 - x0, z1 - z0);
    if (this.length > 0) this.heading = headingTo({ x: x0, z: z0 }, { x: x1, z: z1 });
    this.course = null;
    this.move = this.rolling > 0 ? 'roll' : 'run';
    if (leg.by === 'vault') this.vault(leg);
    else if (leg.by === 'leap') this.leap(y1 - y0);
  }

  private vault(leg: Leg): void {
    const handed = leg.over!.top >= PARKOUR.handFrom;
    this.clip = VAULT_CLIPS[handed ? 'Vault_Hand_R' : 'Vault_R'];
    this.vaultAnim = handed ? 'vaultHandR' : 'vaultR';
    const [x, y, z] = leg.to;
    const over = { ...leg.over!, left: 0, right: 0 };
    this.move = 'vault';
    this.seconds = Math.min(OVER.slowest, Math.max(OVER.quickest, this.length / RUNNER.pace));
    this.course = courseOver(this.clip, { x, y, z, over }, this.length, this.clip.plant[2]);
    this.moment = 0;
  }

  /** A ballistic arc from here to `up` m higher (or lower) over the leg's length. */
  private leap(up: number): void {
    const { gravity, leapRise, stepOff, rollFrom } = RUNNER;
    this.move = 'leap';
    this.rise = -up > rollFrom ? stepOff : Math.sqrt(2 * gravity * (Math.max(0, up) + leapRise));
    this.seconds = (this.rise + Math.sqrt(this.rise ** 2 - 2 * gravity * up)) / gravity;
  }
}

/** `leg`, which began at `start`, run the other way. */
function turnedRound({ to, by, over }: Leg, start: Point): Leg {
  if (!over) return { to: start, by };
  const length = Math.hypot(to[0] - start[0], to[2] - start[2]);
  return { to: start, by, over: { near: length - over.far, far: length - over.near, top: start[1] + over.top - to[1] } };
}
