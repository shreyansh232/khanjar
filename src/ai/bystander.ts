// A man at his post (a clerk at his desk, a prisoner in his cell) who shrinks from violence he can see, as far
// as the walls let him, and goes back to what he was doing when it has been quiet for a while.
import { Vector3 } from 'three';
import type { AnimName, GameContext } from '../core/types';
import type { Body } from './body';
import { distanceXZ, headingTo, type P2 } from './geometry';

/** How long a fright lasts, s. */
export const FRIGHT_SECONDS = 12;
/** How far from his post he will back away, and how fast, m and m/s. */
const BACK_OFF = 2.5;
const SPEED = 2;
const EYE = 1.6;
const FROM = new Vector3();
const TO = new Vector3();

/** Whether someone standing at `from` can see violence at `at`, no farther than `radius`. */
export function sees(ctx: GameContext, from: Vector3, at: P2 & { y?: number }, radius: number): boolean {
  if (distanceXZ(from, at) > radius) return false;
  FROM.copy(from).y += EYE;
  TO.set(at.x, (at.y ?? from.y) + 1, at.z);
  return ctx.collision.lineOfSight(FROM, TO);
}

export class Bystander {
  private post = { x: 0, z: 0 };
  private facing = 0;
  private pose: AnimName;
  private threat: P2 = { x: 0, z: 0 };
  private fright = 0;

  /** `atRest` is what he does at his post. */
  constructor(private readonly ctx: GameContext, private readonly body: Body, private readonly atRest: AnimName = 'idle') {
    this.pose = atRest;
  }

  /** Puts him at his post, calm. */
  settle(x: number, z: number, facing: number): void {
    this.repost(x, z, facing, this.atRest);
    this.body.place(x, z, facing);
    this.body.animate(this.pose);
  }

  /** Gives him another post to walk to, and what he does there; whatever frightened him, he goes. */
  repost(x: number, z: number, facing: number, pose: AnimName): void {
    this.post = { x, z };
    this.facing = facing;
    this.pose = pose;
    this.fright = 0;
  }

  scare(at: P2 & { y?: number }, radius: number): void {
    if (!this.body.alive || !sees(this.ctx, this.body.position, at, radius)) return;
    this.threat = { x: at.x, z: at.z };
    this.fright = FRIGHT_SECONDS;
  }

  /** Moves him as the fright, or the quiet after it, asks. Call before the body's own update. */
  update(dt: number): void {
    if (!this.body.alive) return;
    if (this.fright > 0) this.shrink(dt);
    else this.goBack(dt);
  }

  private shrink(dt: number): void {
    this.fright -= dt;
    const { position } = this.body;
    const heading = headingTo(this.threat, position);
    const away = { x: position.x + Math.sin(heading), z: position.z + Math.cos(heading) };
    const retreating = distanceXZ(position, this.post) < BACK_OFF;
    if (retreating) this.body.dash(this.ctx.collision, away, SPEED, dt);
    this.body.turnTo(headingTo(position, this.threat), dt);
    this.body.animate(retreating ? 'walk' : 'idle');
  }

  private goBack(dt: number): void {
    if (distanceXZ(this.body.position, this.post) <= 0.4) {
      this.body.turnTo(this.facing, dt);
      this.body.animate(this.pose);
      return;
    }
    this.body.animate('walk');
    this.body.navigate(this.ctx.collision, { ...this.post, y: 0 }, SPEED, dt);
  }
}
