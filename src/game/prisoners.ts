// The prisoners in the guardroom cells: they wait until the cell door is unlocked, then run for the gate and
// out onto the road. Their breakout is the distraction (see Guard.lure); they are not victims.
import type { Vector3 } from 'three';
import { Body } from '../ai/body';
import { Bystander, FRIGHT_SECONDS, sees } from '../ai/bystander';
import { distanceXZ, type P2 } from '../ai/geometry';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';

const RUN_SPEED = 3.6;
/** A prisoner this close to a waypoint takes the next one. */
const ARRIVE = 4.2;
/** How much faster one runs who has seen violence. */
const PANIC_PACE = 1.3;

/** Working men, by seed (characters/variants.ts); the last is the mason who asked what was under the marble. */
export const PRISONER_LOOKS = [2, 19, 79];

interface Prisoner {
  body: Body;
  /** While he is still locked up. */
  caged: Bystander;
  /** The waypoint of the escape he is running to. */
  leg: number;
  panic: number;
}

/**
 * Where man `man` makes for on leg `leg`: a spot of his own, so they spread out instead of queuing in the gateway,
 * and at the end each goes a little farther down the road than the man before.
 */
export function runSpot(route: readonly P2[], leg: number, man: number): P2 {
  const goal = route[leg];
  const last = leg === route.length - 1;
  return { x: goal.x + (last ? man * 6 : 0), z: goal.z + (man - 1) * 1.6 };
}

export class Prisoners {
  private readonly prisoners: Prisoner[];
  private freed = false;

  /** `cells` are where each stands; `escape` is the run: the gate, then the road beyond it. */
  constructor(private readonly ctx: GameContext, private readonly cells: readonly Vec2[], private readonly escape: readonly P2[]) {
    this.prisoners = cells.map((_, i) => {
      const body = new Body(ctx, 'civilian', PRISONER_LOOKS[i % PRISONER_LOOKS.length]);
      return { body, caged: new Bystander(ctx, body), leg: 0, panic: 0 };
    });
    this.reset();
  }

  get released(): boolean { return this.freed; }
  get positions(): readonly Vector3[] { return this.prisoners.map((p) => p.body.position); }

  release(): void {
    this.freed = true;
  }

  scare(at: P2 & { y?: number }, radius: number): void {
    for (const prisoner of this.prisoners) {
      if (!this.freed) prisoner.caged.scare(at, radius);
      else if (sees(this.ctx, prisoner.body.position, at, radius)) prisoner.panic = FRIGHT_SECONDS;
    }
  }

  reset(): void {
    this.freed = false;
    this.prisoners.forEach((prisoner, i) => {
      const [x, z] = this.cells[i];
      prisoner.leg = 0;
      prisoner.panic = 0;
      prisoner.caged.settle(x, z, Math.PI);
      prisoner.body.character.root.visible = true;
    });
  }

  update(dt: number): void {
    this.prisoners.forEach((prisoner, i) => {
      if (this.freed) this.run(prisoner, i, dt);
      else prisoner.caged.update(dt);
      prisoner.body.update(dt);
    });
  }

  /** Each takes his next waypoint as he comes to it, so a man held up holds nobody else. */
  private run(prisoner: Prisoner, i: number, dt: number): void {
    const { body, leg } = prisoner;
    if (leg >= this.escape.length) return;
    prisoner.panic = Math.max(0, prisoner.panic - dt);
    const goal = this.escape[leg];
    const last = leg === this.escape.length - 1;
    const spot = runSpot(this.escape, leg, i);
    const speed = (RUN_SPEED - i * 0.15) * (prisoner.panic > 0 ? PANIC_PACE : 1);
    const there = body.navigate(this.ctx.collision, spot, speed, dt);
    body.animate(there ? 'idle' : 'run');
    if (!last && distanceXZ(body.position, goal) < ARRIVE) prisoner.leg++;
    // Out of sight on the road, they melt into the crowd.
    else if (last && there) body.character.root.visible = false;
  }
}
