// The prisoners in the guardroom cells: they wait until the cell door is unlocked, then run for the gate and
// out onto the road. Their breakout is the distraction (see Guard.lure); they are not victims.
import type { Vector3 } from 'three';
import { Body } from '../ai/body';
import type { P2 } from '../ai/geometry';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';

const RUN_SPEED = 3.6;
const ARRIVE = 1.2;

export class Prisoners {
  private readonly bodies: Body[];
  private freed = false;
  private leg = 0;

  /** `cells` are where each stands; `escape` is the run: the gate, then the road beyond it. */
  constructor(private readonly ctx: GameContext, private readonly cells: readonly Vec2[], private readonly escape: readonly P2[]) {
    this.bodies = cells.map((_, i) => new Body(ctx, 'civilian', 400 + i));
    this.reset();
  }

  get released(): boolean { return this.freed; }
  get positions(): readonly Vector3[] { return this.bodies.map((b) => b.position); }

  release(): void {
    this.freed = true;
  }

  reset(): void {
    this.freed = false;
    this.leg = 0;
    this.bodies.forEach((b, i) => {
      const [x, z] = this.cells[i];
      b.place(x, z, Math.PI);
      b.animate('idle');
    });
  }

  update(dt: number): void {
    for (const [i, body] of this.bodies.entries()) {
      if (this.freed && this.leg < this.escape.length) {
        const goal = this.escape[this.leg];
        // Each runs a little behind the one before so they string out.
        if (body.navigate(this.ctx.collision, { x: goal.x, z: goal.z + i * 0.8 }, RUN_SPEED - i * 0.15, dt)) body.animate('idle');
        else body.animate('run');
      }
      body.update(dt);
    }
    if (this.freed && this.leg < this.escape.length && this.bodies.every((b) => Math.hypot(b.position.x - this.escape[this.leg].x, b.position.z - this.escape[this.leg].z) < ARRIVE + 3)) {
      this.leg++;
    }
  }
}
