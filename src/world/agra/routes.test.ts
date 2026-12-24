// Every district walked and climbed in arithmetic: a body on a half-metre grid at street level, and jumps from roof to
// roof. Each district is tested on its own ground so a failure names the place and the search stays small.
import { describe, expect, it } from 'vitest';
import { planFolk } from '../../ai/folkPlan';
import { CollisionWorld, type Collider } from '../../core/collision';
import { addLayoutColliders } from '../colliders';
import type { Vec2 } from '../layout';
import { LEDGE_FACES } from '../ledges';
import { DISTRICTS } from './districts';
import { haveliHouses } from './haveli';
import { PLANKS } from './planks';
import { CITY } from './sites';
import type { District, House, Rect } from './types';

const BODY = { radius: 0.3, height: 1.75, step: 0.45 };
/** What a runner clears from edge to edge, and how much higher the far roof may be. */
const JUMP = { gap: 2.6, up: 1.5, down: 3.5 };
/** Low enough to pull up onto without handholds. */
const MOUNT = 2.6;
const MARGIN = 8;
const CELL = 0.5;

const world = new CollisionWorld();
addLayoutColliders(world);

const grown = ([x0, z0, x1, z1]: Rect, by: number): Rect => [x0 - by, z0 - by, x1 + by, z1 + by];
const near = (c: Collider, [x0, z0, x1, z1]: Rect): boolean => c.box.max.x > x0 && c.box.min.x < x1 && c.box.max.z > z0 && c.box.min.z < z1;

/** Standing room on the ground of a district as a grid of cells, true where a body fits. */
class Ground {
  readonly cols: number;
  readonly rows: number;
  readonly free: Uint8Array;
  readonly seen: Uint8Array;

  constructor(readonly area: Rect) {
    this.cols = Math.ceil((area[2] - area[0]) / CELL) + 1;
    this.rows = Math.ceil((area[3] - area[1]) / CELL) + 1;
    this.free = new Uint8Array(this.cols * this.rows).fill(1);
    this.seen = new Uint8Array(this.free.length);
    for (const c of world.colliders) if (near(c, area) && c.box.max.y > BODY.step && c.box.min.y < BODY.height) this.block(c);
  }

  private block({ box }: Collider): void {
    const lo = (v: number, from: number): number => Math.max(0, Math.floor((v - BODY.radius - from) / CELL) + 1);
    const hi = (v: number, from: number, n: number): number => Math.min(n - 1, Math.ceil((v + BODY.radius - from) / CELL) - 1);
    for (let j = lo(box.min.z, this.area[1]); j <= hi(box.max.z, this.area[1], this.rows); j++) {
      this.free.fill(0, j * this.cols + lo(box.min.x, this.area[0]), j * this.cols + hi(box.max.x, this.area[0], this.cols) + 1);
    }
  }

  cell([x, z]: Vec2): number {
    return Math.round((x - this.area[0]) / CELL) + this.cols * Math.round((z - this.area[1]) / CELL);
  }

  point(i: number): Vec2 {
    return [this.area[0] + (i % this.cols) * CELL, this.area[1] + Math.floor(i / this.cols) * CELL];
  }

  /** Marks everything that can be walked to from cell `from` and returns those cells. */
  flood(from: number): number[] {
    const found = [from];
    this.seen[from] = 1;
    for (let k = 0; k < found.length; k++) {
      const i = found[k];
      const x = i % this.cols;
      for (const j of [x > 0 ? i - 1 : -1, x < this.cols - 1 ? i + 1 : -1, i - this.cols, i + this.cols]) {
        if (j < 0 || j >= this.free.length || this.seen[j] || !this.free[j]) continue;
        this.seen[j] = 1;
        found.push(j);
      }
    }
    return found;
  }
}

/** Ground nobody is meant to reach: the mosque's own court, behind shut gates and an unseen lid. */
const CLOSED: readonly string[] = ['mosque'];

/** A way out of a closed yard other than walking: something low enough to mount, or a wall with handholds. */
function hasExit(cells: readonly number[], g: Ground): boolean {
  const points = cells.map((i) => g.point(i));
  const touches = (x0: number, z0: number, x1: number, z1: number): boolean => points.some(([x, z]) => x > x0 - 0.9 && x < x1 + 0.9 && z > z0 - 0.9 && z < z1 + 0.9);
  const low = world.colliders.some(({ box, tag }) => tag !== 'bounds' && box.max.y > BODY.step && box.max.y <= MOUNT && box.min.y < 1 && touches(box.min.x, box.min.z, box.max.x, box.max.z));
  return low || LEDGE_FACES.some((f) => {
    const [dx, dz] = [Math.abs(f.along.x) * (f.width / 2), Math.abs(f.along.z) * (f.width / 2)];
    return touches(f.origin.x - dx, f.origin.z - dz, f.origin.x + dx, f.origin.z + dz) && points.some(([x, z]) => (x - f.origin.x) * f.normal.x + (z - f.origin.z) * f.normal.z > 0);
  });
}

const FOLK = planFolk(1631);
const standing = (district: string): Vec2[] => FOLK.flatMap((p) => (p.kind === 'stand' && p.district === district ? p.places : [])).filter((p) => p.level === undefined).map((p): Vec2 => [p.x, p.z]);

const walked = DISTRICTS.filter((d) => d.paths.length > 0);

describe.each(walked)('$name on foot', (d) => {
  const ground = new Ground(grown(d.area, MARGIN));
  const inside = ([x, z]: Vec2): boolean => x > ground.area[0] + 1 && x < ground.area[2] - 1 && z > ground.area[1] + 1 && z < ground.area[3] - 1;
  const main = new Set(ground.flood(ground.cell(d.paths.flat().find(inside)!)));

  // The middle of a ring may be a heap or a camel, so it is the people round it who are looked for. Whoever stands on
  // steps or in the river has a `level` of his own, which folkPlan.test.ts checks for a floor.
  it('joins every path and everyone who stands about in the street', () => {
    const nearby = ([x, z]: Vec2): boolean => [0, CELL, -CELL].some((a) => [0, CELL, -CELL].some((b) => main.has(ground.cell([x + a, z + b]))));
    const lost = [...d.paths.flat(), ...standing(d.id)].filter((p) => inside(p) && !nearby(p));
    expect(lost).toEqual([]);
  });

  it('has no yard you can drop into and not leave', () => {
    const traps: string[] = [];
    for (let i = 0; i < ground.free.length; i++) {
      if (!ground.free[i] || ground.seen[i]) continue;
      const yard = ground.flood(i);
      const [x, z] = ground.point(i);
      const edge = yard.some((c) => c % ground.cols === 0 || c % ground.cols === ground.cols - 1 || c < ground.cols || c >= ground.free.length - ground.cols);
      const closed = DISTRICTS.some((o) => CLOSED.includes(o.id) && x > o.area[0] - 1 && x < o.area[2] + 1 && z > o.area[1] - 1 && z < o.area[3] + 1);
      const beyond = x < CITY[0] || z < CITY[1] || x > CITY[2] || z > CITY[3];
      if (!edge && !closed && !beyond && yard.length > 3 && !hasExit(yard, ground)) traps.push(`${x.toFixed(1)}, ${z.toFixed(1)} (${yard.length} cells)`);
    }
    expect(traps).toEqual([]);
  });
});

describe('the planks', () => {
  it.each(PLANKS.map(([from, to, y]) => ({ from, to, y })))('lands clear at both ends of $from', ({ from, to, y }) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    for (const [x, z] of [[from[0] - dx * 0.9, from[1] - dz * 0.9], [to[0] + dx * 0.9, to[1] + dz * 0.9]]) {
      const inTheWay = world.colliders.filter(({ box, tag }) => tag !== 'plank' && box.max.y > y + BODY.step && box.min.y < y + BODY.height
        && box.max.x > x - 0.3 && box.min.x < x + 0.3 && box.max.z > z - 0.3 && box.min.z < z + 0.3);
      expect(inTheWay.map((c) => `${c.tag} at ${x.toFixed(1)}, ${z.toFixed(1)}`)).toEqual([]);
      expect(world.groundAt(x, z, y + 0.3), 'a roof to step onto').toBeGreaterThan(y - 1.2);
    }
  });
});

const gapBetween = (a: Collider, b: Collider): number => Math.hypot(
  Math.max(0, a.box.min.x - b.box.max.x, b.box.min.x - a.box.max.x), Math.max(0, a.box.min.z - b.box.max.z, b.box.min.z - a.box.max.z),
);

/** Roofs joined by jumps both ways, as groups. */
function roofGroups(roofs: readonly Collider[]): Collider[][] {
  const left = new Set(roofs);
  const groups: Collider[][] = [];
  for (const first of roofs) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (const a of group) for (const b of left) {
      if (gapBetween(a, b) <= JUMP.gap && Math.abs(a.box.max.y - b.box.max.y) <= JUMP.up) {
        left.delete(b);
        group.push(b);
      }
    }
    groups.push(group);
  }
  return groups;
}

describe.each(DISTRICTS.filter((d) => d.houses.length > 0))('$name over the roofs', (d: District) => {
  const houses = [...d.houses, ...d.havelis.flatMap(haveliHouses)];
  const roofs = world.colliders.filter((c) => c.climbable && c.box.max.y > MOUNT && near(c, grown(d.area, MARGIN)));
  const groups = roofGroups(roofs);
  const held = (g: readonly Collider[]): House[] => houses.filter((h) => g.some((c) => c.tag === h.id));
  const climbed = new Set(LEDGE_FACES.map((f) => f.buildingId));

  it('lets a runner cross most of the quarter without touching the street', () => {
    const own = groups.map(held).reduce((a, b) => (b.length > a.length ? b : a));
    const missed = houses.filter((h) => !own.includes(h)).map((h) => h.id);
    expect(own.length / houses.length, `cut off: ${missed.join(' ')}`).toBeGreaterThanOrEqual(0.75);
  });

  it('gives every roof a way up', () => {
    const stranded = houses.filter((h) => !climbed.has(h.id) && !groups.some((g) => g.some((c) => c.tag === h.id) && g.some((c) => climbed.has(c.tag ?? ''))));
    expect(stranded.map((h) => h.id)).toEqual([]);
  });
});
