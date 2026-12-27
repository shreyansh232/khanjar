// The gate crowd: porters carrying sacks from the maidan through the fort gate to the magazine, and walking back without.
// They are the only crowd the player can blend into inside the fort. Pure route logic is in `walkAlong`.
// Each porter walks to his place in the group through the world, gives way to whoever is there, and the
// group waits for him; from violence they can see, they turn back along their road.
import { Vector3 } from 'three';
import { SACK_REST } from '../characters/sack';
import type { GameContext } from '../core/types';
import type { Vec2 } from '../world/layout';
import { Body } from './body';
import { distanceXZ, headingTo, type P2 } from './geometry';
import { stepToward } from './path';
import { type Fixed, keepApart } from './separation';

const SPEED = 1.3;
/** Seconds a group waits at either end of the route (unloading, loading). */
const WAIT = 2;
/** Seconds between group departures from the same end, so the gate is rarely empty. */
const SPACING = 2.2;
/** A porter out of his place hurries; further out than `NEAR` he needs a path back to it, m and m/s. */
const HURRY = 2.2;
const BEHIND = 0.4;
const NEAR = 2.5;
/** The group halts for a man this far behind, but not for ever, m and s. */
const STRAGGLE = 1.8;
const LONGEST_HALT = 6;
/** How long a fright lasts, and the pace they make off at, s and m/s. */
const PANIC_SECONDS = 12;
const PANIC_SPEED = 3.2;
const EYE = 1.6;
const FROM = new Vector3();
const TO = new Vector3();
const SWUNG_FROM = new Vector3();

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

/** Sends `w` back the way he came, from wherever on a leg he is. */
export function turnBack(w: Walker, route: readonly Vec2[]): void {
  w.index = Math.min(route.length - 1, Math.max(0, w.index + w.direction));
  w.direction = w.direction === 1 ? -1 : 1;
  w.waiting = 0;
}

/** A step from `from` to `to` that is not to be taken for now. */
export type Barred = (from: P2, to: P2) => boolean;

interface Group {
  walker: Walker;
  members: { body: Body; side: number; ahead: number }[];
  /** Seconds the group has stood waiting for a straggler, and seconds of fright left. */
  halted: number;
  panic: number;
  /** On the way in, each with a sack. */
  loaded: boolean;
}

export class Porters {
  private readonly groups: Group[];

  constructor(private readonly ctx: GameContext, private readonly route: readonly Vec2[], groups = 2, size = 3) {
    this.groups = Array.from({ length: groups }, (_, g) => ({
      walker: newWalker(route, 0),
      halted: 0,
      panic: 0,
      loaded: false,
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
      group.halted = 0;
      group.panic = 0;
      group.loaded = false;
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

  /** Violence at `at`: every group with a man within `radius` who can see it turns back and hurries off. */
  scare(at: P2 & { y?: number }, radius: number): void {
    TO.set(at.x, (at.y ?? 0) + 1, at.z);
    for (const group of this.groups) {
      const saw = group.members.some(({ body }) => body.alive && distanceXZ(body.position, at) <= radius
        && this.ctx.collision.lineOfSight(FROM.copy(body.position).setY(body.position.y + EYE), TO));
      if (!saw) continue;
      if (group.panic <= 0) this.retreat(group, at);
      group.panic = PANIC_SECONDS;
    }
  }

  /** Turns the group round if the violence lies the way it is walking. */
  private retreat({ walker }: Group, at: P2): void {
    const [x, z] = this.route[Math.min(this.route.length - 1, Math.max(0, walker.index + walker.direction))];
    const ahead = (x - walker.at.x) * (at.x - walker.at.x) + (z - walker.at.z) * (at.z - walker.at.z) > 0;
    if (ahead) turnBack(walker, this.route);
    else walker.waiting = 0;
  }

  /** `others` are whom porters walk round: the player, the guards. A group waits rather than take a `barred` step. */
  update(dt: number, others: readonly Fixed[], barred: Barred | null = null): void {
    for (const group of this.groups) this.walk(group, dt, barred);
    keepApart(this.living, others, dt);
    for (const group of this.groups) this.carry(group, dt);
  }

  /** They load at the maidan and put down at the magazine: a sack on every shoulder on the way in, and none back. */
  private carry(group: Group, dt: number): void {
    const { walker, panic } = group;
    if (panic <= 0 && walker.waiting <= 0) group.loaded = walker.direction === 1;
    for (const { body } of group.members) {
      const loaded = body.alive && group.loaded;
      body.character.shoulder(loaded, loaded ? SWUNG_FROM.set(body.position.x, body.position.y + SACK_REST, body.position.z) : undefined);
      body.update(dt);
    }
  }

  private walk(group: Group, dt: number, barred: Barred | null): void {
    group.panic = Math.max(0, group.panic - dt);
    const speed = group.panic > 0 ? PANIC_SPEED : SPEED;
    const straggler = group.members.some((m) => m.body.alive && distanceXZ(m.body.position, this.slot(group, m)) > STRAGGLE);
    group.halted = straggler ? group.halted + dt : 0;
    const waiting = straggler && group.halted < LONGEST_HALT;
    // Having fled to the end of the road, they stop there until the fright has worn off.
    const cowering = group.panic > 0 && group.walker.waiting > 0;
    const { at, heading } = group.walker;
    const held = barred !== null && this.stoppedShort(at, { x: at.x + Math.sin(heading), z: at.z + Math.cos(heading) }, barred);
    const walking = !waiting && !cowering && !held && walkAlong(group.walker, this.route, speed, WAIT, dt);
    for (const m of group.members) {
      if (!m.body.alive) continue;
      const waits = barred !== null && this.stoppedShort(m.body.position, this.slot(group, m), barred);
      const moving = !waits && (this.follow(group, m, speed, dt) || walking);
      m.body.animate(!moving ? 'idle' : group.panic > 0 ? 'run' : 'walk');
    }
  }

  /** The next metre from `from` toward `to` is not to be taken. */
  private stoppedShort(from: P2, to: P2, barred: Barred): boolean {
    return distanceXZ(from, to) > BEHIND && barred(from, stepToward(from, to, 1));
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

  /** A step towards his place beside the leader; true while he is out of it. */
  private follow(group: Group, m: Group['members'][number], speed: number, dt: number): boolean {
    const slot = this.slot(group, m);
    const gap = distanceXZ(m.body.position, slot);
    const pace = gap > BEHIND ? Math.max(HURRY, speed + 0.5) : speed;
    if (gap > NEAR) m.body.navigate(this.ctx.collision, { ...slot, y: 0 }, pace, dt);
    else if (gap > 0.05) m.body.dash(this.ctx.collision, slot, pace, dt);
    if (gap > 0.2) return true;
    m.body.turnTo(group.walker.heading, dt);
    return false;
  }
}
