// The gate crowd: porters carrying sacks from the maidan through the fort gate to the magazine and back.
// They are the only crowd the player can blend into inside the fort. Pure route logic is in `walkAlong`.
import type { Vector3 } from 'three';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Body } from './body';
import { headingTo, type P2 } from './geometry';
import { stepToward } from './path';

const SPEED = 1.3;
/** Seconds a group waits at either end of the route (unloading, loading). */
const WAIT = 2;
/** Seconds between group departures from the same end, so the gate is rarely empty. */
const SPACING = 2.2;

/** A point travelling a polyline back and forth at `speed`, waiting `wait` s at each end. */
export interface Walker {
  at: P2;
  index: number;
  direction: 1 | -1;
  waiting: number;
  heading: number;
}

export function newWalker(route: readonly Vec2[], start = 0): Walker {
  const [x, z] = route[start];
  const [nx, nz] = route[Math.min(start + 1, route.length - 1)];
  return { at: { x, z }, index: start, direction: 1, waiting: 0, heading: headingTo({ x, z }, { x: nx, z: nz }) };
}

/** Advances `w` by `dt`; true while it is walking. */
export function walkAlong(w: Walker, route: readonly Vec2[], speed: number, wait: number, dt: number): boolean {
  if (w.waiting > 0) {
    w.waiting -= dt;
    return false;
  }
  const next = route[Math.min(route.length - 1, Math.max(0, w.index + w.direction))];
  const goal = { x: next[0], z: next[1] };
  const step = stepToward(w.at, goal, speed * dt);
  w.heading = headingTo(w.at, goal);
  w.at = { x: step.x, z: step.z };
  if (step.arrived) {
    w.index += w.direction;
    const last = route.length - 1;
    if (w.index >= last || w.index <= 0) {
      w.direction = w.index >= last ? -1 : 1;
      w.waiting = wait;
    }
  }
  return true;
}

interface Group {
  walker: Walker;
  members: { body: Body; side: number; ahead: number }[];
}

export class Porters {
  private readonly groups: Group[];

  constructor(ctx: GameContext, private readonly route: readonly Vec2[], groups = 2, size = 3) {
    this.groups = Array.from({ length: groups }, (_, g) => ({
      walker: newWalker(route, 0),
      members: Array.from({ length: size }, (_, m) => ({
        body: new Body(ctx, 'civilian', 300 + g * size + m), side: (m % 2 === 0 ? -0.7 : 0.7), ahead: -m * 1.2,
      })),
    }));
    this.reset();
  }

  /** Every living porter's feet (live references). */
  get positions(): readonly Vector3[] {
    return this.living.map((b) => b.position);
  }

  /** Porters still standing (the ones the player can strike). */
  get living(): readonly Body[] {
    return this.groups.flatMap((g) => g.members.map((m) => m.body)).filter((b) => b.alive);
  }

  reset(): void {
    this.groups.forEach((group, g) => {
      group.walker = newWalker(this.route, 0);
      // Groups leave staggered and wait apart, so the gate is never a wall of people.
      group.walker.waiting = g * SPACING * 3;
      if (g % 2 === 1) group.walker = this.midway(group.walker);
      for (const m of group.members) this.place(group, m);
    });
  }

  /** A walker part-way along the route, heading out, so the second group is not queued behind the first. */
  private midway(w: Walker): Walker {
    const i = Math.floor((this.route.length - 1) / 2);
    const [x, z] = this.route[i];
    return { ...w, at: { x, z }, index: i, direction: 1, waiting: 0 };
  }

  update(dt: number): void {
    for (const group of this.groups) {
      const walking = walkAlong(group.walker, this.route, SPEED, WAIT, dt);
      for (const m of group.members) {
        if (m.body.alive) {
          this.follow(group, m);
          m.body.animate(walking ? 'walk' : 'idle');
        }
        m.body.update(dt);
      }
    }
  }

  private slot(group: Group, m: Group['members'][number]): P2 {
    const { walker } = group;
    const sin = Math.sin(walker.heading);
    const cos = Math.cos(walker.heading);
    return { x: walker.at.x + cos * m.side + sin * m.ahead, z: walker.at.z - sin * m.side + cos * m.ahead };
  }

  private place(group: Group, m: Group['members'][number]): void {
    const slot = this.slot(group, m);
    m.body.place(slot.x, slot.z, group.walker.heading);
  }

  /** Moves to the slot beside the leader without restarting the walk clip. */
  private follow(group: Group, m: Group['members'][number]): void {
    const slot = this.slot(group, m);
    m.body.position.x = slot.x;
    m.body.position.z = slot.z;
    m.body.facing = group.walker.heading;
  }
}
