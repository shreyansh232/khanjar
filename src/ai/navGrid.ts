// The world as walking bodies see it: 0.5 m cells, each standing on whatever floor a body arriving from a
// neighbour would step onto, so stairs and wall walks connect by themselves. Pure: boxes in, walkability out.
import type { Box3 } from 'three';
import { STEP_HEIGHT, type CollisionWorld } from '../core/collision';
import type { P2 } from './geometry';

export const CELL = 0.5;
const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.8;
/** Footprint a drop is looked for under: ground must be within a step of the feet there. Small, so a body can walk right to an edge. */
const SUPPORT_RADIUS = 0.1;
/** A crack no wider than this is strode over: masonry boxes need not meet exactly, m. */
const CRACK = 0.6;
/** A straight walk is checked this often, m: close enough that a stair never rises two steps between samples. */
const SAMPLE = 0.25;
/** Side of a broadphase bucket, m. */
const BUCKET = 2;
/** Rings of cells searched for somewhere to stand near a point that is inside something. */
const SNAP_RINGS = 3;
/** Heights are told apart to 5 cm. */
const HEIGHT_STEPS = 20;
/** Cells remembered between searches; past this the cache is dropped, so a big map cannot fill memory. */
const CACHE_LIMIT = 120_000;
/** A step of exactly `STEP_HEIGHT` must count as one however the floats round (1.33 - 0.88 > 0.45). */
const REACH = STEP_HEIGHT + 1e-3;
/** A body raised this little over the ground under its centre can simply hop down off the edge that holds it. */
const HOP = 1.2;

export interface NavPoint extends P2 {
  y: number;
}

/** A cell at one floor height. `links` (walkable neighbours) is filled on first use. */
export interface NavNode extends NavPoint {
  readonly ix: number;
  readonly iz: number;
  links: NavNode[] | null;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export class NavGrid {
  /** Bumped whenever the colliders change (a door opens or shuts); paths planned before are stale. */
  version = 0;
  private revision = -1;
  private readonly buckets = new Map<number, Box3[]>();
  private readonly nodes = new Map<number, NavNode>();

  constructor(private readonly world: CollisionWorld) {
    this.refresh();
  }

  /** Rebuilds the broadphase and forgets every node if the colliders have changed. */
  refresh(): void {
    if (this.world.revision === this.revision) return;
    this.revision = this.world.revision;
    this.version++;
    this.buckets.clear();
    this.nodes.clear();
    for (const { box } of this.world.colliders) this.file(box);
  }

  /** Call only between searches: a search holds on to its cells. */
  trim(limit = CACHE_LIMIT): void {
    if (this.nodes.size > limit) this.nodes.clear();
  }

  /** `CollisionWorld.groundAt`, looking only at the boxes nearby. */
  ground(x: number, z: number, y: number, radius: number): number {
    let best = 0;
    for (const box of this.buckets.get(bucketKey(x, z)) ?? []) {
      const top = box.max.y;
      if (top <= y + STEP_HEIGHT && top > best && overlaps(box, x, z, radius)) best = top;
    }
    return best;
  }

  /**
   * The ground a body at `y` stands on at (x, z): under its centre or, over a crack it can stride, what holds it
   * on both sides. The planner and the body both ask this, so they agree on what a drop is.
   */
  footing(x: number, z: number, y: number): number {
    const under = this.ground(x, z, y, SUPPORT_RADIUS);
    return y - under <= REACH ? under : Math.max(under, this.across(x, z, y));
  }

  /** The lower side of a crack under (x, z), whichever way it runs, or 0. A real edge has one side only. */
  private across(x: number, z: number, y: number): number {
    return Math.max(this.crack(x, z, y, 'x', 'z'), this.crack(x, z, y, 'z', 'x'));
  }

  /**
   * Measured edge to edge, so that a crack is strode over from anywhere above it or not at all: were only part of one
   * to hold him, the planner's samples could step over the rest and send him where his own short steps cannot go.
   */
  private crack(x: number, z: number, y: number, along: 'x' | 'z', side: 'x' | 'z'): number {
    const at = { x, z };
    let [near, far, nearTop, farTop] = [-Infinity, Infinity, 0, 0];
    for (const { min, max } of this.buckets.get(bucketKey(x, z)) ?? []) {
      if (max.y > y + STEP_HEIGHT || max.y < y - REACH || at[side] <= min[side] || at[side] >= max[side]) continue;
      if (max[along] <= at[along] && max[along] > near) [near, nearTop] = [max[along], max.y];
      if (min[along] >= at[along] && min[along] < far) [far, farTop] = [min[along], max.y];
    }
    return far - near <= CRACK ? Math.min(nearTop, farTop) : 0;
  }

  /**
   * Moving to (x, z) would lift a body at `y` by the edge of its footprint onto something more than a step over the
   * ground under its centre, as along the side of a stair. `step` refuses such a place, so a walker must too: once
   * up there he can neither go on nor drop off.
   */
  creeps(x: number, z: number, y: number): boolean {
    const held = this.ground(x, z, y, BODY_RADIUS);
    return held > y && held - this.footing(x, z, y) > REACH;
  }

  /** The height a body standing at `y` has after moving to (x, z), or null: a wall, a low beam or a drop. */
  step(x: number, z: number, y: number): number | null {
    let floor = 0;
    let support = 0;
    let ceiling = Infinity;
    for (const box of this.buckets.get(bucketKey(x, z)) ?? []) {
      if (!overlaps(box, x, z, BODY_RADIUS)) continue;
      const top = box.max.y;
      if (top > y + REACH) {
        if (box.min.y < y + BODY_HEIGHT) return null;
        ceiling = Math.min(ceiling, box.min.y);
        continue;
      }
      if (top > floor) floor = top;
      if (top > support && overlaps(box, x, z, SUPPORT_RADIUS)) support = top;
    }
    if (y - support > REACH) support = Math.max(support, this.across(x, z, y));
    // `floor - support`: never let a footprint creep up the side of a stair and strand the body there.
    return y - support > REACH || floor - support > REACH || ceiling < floor + BODY_HEIGHT ? null : floor;
  }

  /**
   * Where a walk from `at` starts: its own height, or the ground under its centre when only the edge of the
   * footprint holds it up (or it is still falling the last of a step).
   */
  settle(at: NavPoint): NavPoint {
    const ground = this.footing(at.x, at.z, at.y);
    const stranded = at.y - ground > REACH && at.y - ground <= HOP;
    return { x: at.x, z: at.z, y: stranded ? ground : at.y };
  }

  /** Walks the straight line from `from` to (x, z): the height arrived at, or null if the way is not clear. */
  walk(from: NavPoint, x: number, z: number): number | null {
    const dx = x - from.x;
    const dz = z - from.z;
    const samples = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SAMPLE));
    let y: number | null = from.y;
    for (let i = 1; i <= samples && y !== null; i++) y = this.step(from.x + (dx * i) / samples, from.z + (dz * i) / samples, y);
    return y;
  }

  /**
   * Cells a body could stand in near `at`, nearest ring first: those of the first ring holding any.
   * `reach` accepts a cell centre reached from `at` (a start) rather than merely standable at its height (a goal).
   */
  near(at: NavPoint, reach: boolean, rings = SNAP_RINGS): NavNode[] {
    const cx = Math.floor(at.x / CELL);
    const cz = Math.floor(at.z / CELL);
    for (let ring = 1; ring <= rings; ring++) {
      const found: NavNode[] = [];
      for (let ix = cx - ring; ix <= cx + ring; ix++) {
        for (let iz = cz - ring; iz <= cz + ring; iz++) {
          const x = (ix + 0.5) * CELL;
          const z = (iz + 0.5) * CELL;
          const y = reach ? this.walk(at, x, z) : this.step(x, z, at.y);
          if (y !== null) found.push(this.node(ix, iz, y));
        }
      }
      if (found.length) return found;
    }
    return [];
  }

  /** The neighbours a body can walk to from `node` (diagonals only where both sides are open: no corner cutting). */
  links(node: NavNode): NavNode[] {
    if (node.links) return node.links;
    const links: NavNode[] = [];
    const open = new Set<number>();
    for (const [dx, dz] of SIDES) {
      const next = this.neighbour(node, dx, dz);
      if (!next) continue;
      links.push(next);
      open.add(dx + 3 * dz);
    }
    for (const [dx, dz] of DIAGONALS) {
      if (!open.has(dx) || !open.has(3 * dz)) continue;
      const next = this.neighbour(node, dx, dz);
      if (next) links.push(next);
    }
    return (node.links = links);
  }

  private neighbour(from: NavNode, dx: number, dz: number): NavNode | null {
    const y = this.walk(from, from.x + dx * CELL, from.z + dz * CELL);
    return y === null ? null : this.node(from.ix + dx, from.iz + dz, y);
  }

  private node(ix: number, iz: number, y: number): NavNode {
    // Room for ±16 km of ground and 200 m of height: no map's bounds are built in.
    const key = ((ix + 32_768) * 65_536 + (iz + 32_768)) * 4096 + Math.round(y * HEIGHT_STEPS);
    let node = this.nodes.get(key);
    if (!node) this.nodes.set(key, (node = { ix, iz, x: (ix + 0.5) * CELL, z: (iz + 0.5) * CELL, y, links: null }));
    return node;
  }

  /** Files a box under every bucket a body footprint inside it could be looked up from. */
  private file(box: Box3): void {
    // Filed this far out, a point's own bucket knows every box a footprint or a crack there could touch.
    for (let x = index(box.min.x - CRACK); x <= index(box.max.x + CRACK); x++) {
      for (let z = index(box.min.z - CRACK); z <= index(box.max.z + CRACK); z++) {
        const key = x * 4096 + z;
        const bucket = this.buckets.get(key);
        if (bucket) bucket.push(box);
        else this.buckets.set(key, [box]);
      }
    }
  }
}

function index(v: number): number {
  return Math.floor(v / BUCKET);
}

function bucketKey(x: number, z: number): number {
  return index(x) * 4096 + index(z);
}

function overlaps(box: Box3, x: number, z: number, r: number): boolean {
  return x + r > box.min.x && x - r < box.max.x && z + r > box.min.z && z - r < box.max.z;
}
