// What takes an unaware guard off his round for a while: going to look at a noise, or standing where the level has
// him. Whoever sees or is shouted for drops it.
import type { CollisionWorld } from '../core/collision';
import type { Body } from './body';
import { headingTo } from './geometry';
import { Inquiry } from './hearing';
import type { Goal } from './pathSearch';

const WALK_SPEED = 1.4;
/** Near enough to where the noise was to look about him, m. */
const AT_NOISE = 1.3;
const AT_POST = 0.3;
const LOOK_AROUND_RATE = 1.4;

export interface Post {
  readonly at: Goal;
  readonly face: number;
  /** Down on his heels there. */
  readonly crouched?: boolean;
  /** Too taken up with what he is at to hear anything. */
  readonly deaf?: boolean;
}

export class Errand {
  private post: Post | null = null;
  private noise: { at: Goal; readonly inquiry: Inquiry } | null = null;
  private looking = 0;

  /** `back` sends him to his round again. */
  constructor(private readonly collision: CollisionWorld, private readonly body: Body, private readonly back: () => void) {}

  get heeding(): boolean { return this.noise !== null; }
  get deaf(): boolean { return this.post?.deaf ?? false; }
  get crouched(): boolean { return !this.noise && (this.post?.crouched ?? false); }

  stand(post: Post | null): void {
    if (!post && this.post) this.back();
    this.post = post;
  }

  hear(at: Goal): void {
    if (this.noise) this.noise.inquiry.again();
    this.noise = { at, inquiry: this.noise?.inquiry ?? new Inquiry() };
  }

  /** Something worse than a noise: whatever he went to see is forgotten. */
  drop(): void {
    this.noise = null;
  }

  reset(): void {
    this.noise = null;
    this.post = null;
  }

  /** Whether it has his legs this frame. */
  update(dt: number): boolean {
    if (this.noise) return this.heed(dt, this.noise);
    if (!this.post) return false;
    const { at, face, crouched } = this.post;
    const there = this.within(at, AT_POST) || this.walk(at, dt);
    if (there) {
      this.body.animate(crouched ? 'kneel' : 'idle');
      this.body.turnTo(face, dt);
    }
    return true;
  }

  private heed(dt: number, { at, inquiry }: { at: Goal; inquiry: Inquiry }): boolean {
    const there = inquiry.phase === 'go' && (this.within(at, AT_NOISE) || this.walk(at, dt) || this.body.unreachable);
    const phase = inquiry.step(dt, there);
    if (phase === 'turn') {
      this.looking = 0;
      this.body.animate('idle');
      this.body.turnTo(headingTo(this.body.position, at), dt);
    } else if (phase === 'look') {
      this.looking += dt;
      this.body.animate('idle');
      this.body.turnTo(this.body.facing + LOOK_AROUND_RATE * dt * Math.sign(Math.sin(this.looking * 1.8)), dt);
    } else if (phase === 'done') {
      this.noise = null;
      if (!this.post) this.back();
    }
    return true;
  }

  private within(at: Goal, metres: number): boolean {
    const { x, z } = this.body.position;
    return Math.hypot(at.x - x, at.z - z) <= metres;
  }

  private walk(at: Goal, dt: number): boolean {
    this.body.animate('walk');
    return this.body.navigate(this.collision, at, WALK_SPEED, dt);
  }
}
