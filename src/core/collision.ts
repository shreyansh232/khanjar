// Axis-aligned box collision for an upright body. The whole bazaar is boxes
// (buildings, planks, stalls), so this replaces a physics engine.
import { Box3, Ray, Vector3 } from 'three';
import { ColliderGrid } from './colliderGrid';

export interface Collider {
  readonly box: Box3;
  /** Walls the player can climb (buildings). */
  readonly climbable: boolean;
  readonly tag?: string;
}

export interface MoveResult {
  grounded: boolean;
  /** Collider that blocked horizontal motion this step, if any. */
  wall: Collider | null;
  hitCeiling: boolean;
}

/** Boxes whose top is this close above the feet are stepped onto, not blocked by. */
export const STEP_HEIGHT = 0.45;

const EPS = 1e-4;
const SIGHT_DIR = new Vector3();
const SIGHT_HIT = new Vector3();
const SIGHT_RAY = new Ray();

export class CollisionWorld {
  /** Every collider, in the order added. Change it only through add, remove and restore. */
  readonly colliders: Collider[] = [];
  private readonly grid = new ColliderGrid();
  private changes = 0;

  /** Grows with every change to the colliders, so whatever is derived from them knows to rebuild. */
  get revision(): number {
    return this.changes;
  }

  add(box: Box3, climbable = false, tag?: string): Collider {
    const collider = { box, climbable, tag };
    this.colliders.push(collider);
    this.grid.add(collider);
    this.changes++;
    return collider;
  }

  /**
   * Takes every collider tagged `tag` out of the world (a door opened); returns them so `restore` can put them
   * back. Nothing else changes: bodies already standing in the gap are simply free.
   */
  remove(tag: string): Collider[] {
    const taken = this.colliders.filter((c) => c.tag === tag);
    for (const c of taken) {
      this.colliders.splice(this.colliders.indexOf(c), 1);
      this.grid.remove(c);
      this.changes++;
    }
    return taken;
  }

  /** Puts colliders taken out by `remove` back (a restart). */
  restore(colliders: readonly Collider[]): void {
    for (const c of colliders) {
      if (this.colliders.includes(c)) continue;
      this.colliders.push(c);
      this.grid.add(c);
      this.changes++;
    }
  }

  /**
   * The colliders that may touch the square of half-size `radius` round (x, z), in the order of `colliders`:
   * climbing and vaulting take the first that fits.
   */
  near(x: number, z: number, radius: number): readonly Collider[] {
    return this.grid.orderedAround(x, z, radius, 0).map((entry) => entry.collider);
  }

  /** True inside a collider. */
  solidAt(x: number, y: number, z: number): boolean {
    for (const { box } of this.grid.around(x, z, 0)) {
      if (y > box.min.y && y < box.max.y && overlapsXZ(box, x, z, 0)) return true;
    }
    return false;
  }

  /** Top of the highest surface under (x, z) that is at or below `y + STEP_HEIGHT`. Ground is 0. */
  groundAt(x: number, z: number, y: number, radius = 0): number {
    let best = 0;
    for (const { box } of this.grid.around(x, z, radius)) {
      if (!overlapsXZ(box, x, z, radius)) continue;
      const top = box.max.y;
      if (top <= y + STEP_HEIGHT && top > best) best = top;
    }
    return best;
  }

  /**
   * Moves a body (square footprint of half-size `radius`, height `height`, feet at `pos`)
   * by `delta`, resolving X, Z, then Y. Mutates `pos`.
   */
  move(pos: Vector3, delta: Vector3, radius: number, height: number): MoveResult {
    const result: MoveResult = { grounded: false, wall: null, hitCeiling: false };
    this.moveHorizontal(pos, 'x', delta.x, radius, height, result);
    this.moveHorizontal(pos, 'z', delta.z, radius, height, result);

    const floor = this.groundAt(pos.x, pos.z, pos.y, radius);
    const nextY = pos.y + delta.y;
    if (delta.y > 0) {
      const ceiling = this.ceilingAbove(pos, radius, height);
      if (nextY + height > ceiling) {
        pos.y = ceiling - height;
        result.hitCeiling = true;
      } else {
        pos.y = nextY;
      }
    } else if (nextY <= floor) {
      pos.y = floor;
      result.grounded = true;
    } else {
      pos.y = nextY;
    }
    return result;
  }

  /** True when nothing blocks the straight segment from `a` to `b`. Allocation-free: called many times a frame. */
  lineOfSight(a: Vector3, b: Vector3): boolean {
    const dist = SIGHT_DIR.subVectors(b, a).length();
    if (dist < EPS) return true;
    SIGHT_RAY.origin.copy(a);
    SIGHT_RAY.direction.copy(SIGHT_DIR).divideScalar(dist);
    for (const { box } of this.grid.along(a.x, a.z, b.x, b.z)) {
      if (box.containsPoint(a) || box.containsPoint(b)) continue;
      if (SIGHT_RAY.intersectBox(box, SIGHT_HIT) && SIGHT_HIT.distanceTo(a) < dist) return false;
    }
    return true;
  }

  private moveHorizontal(
    pos: Vector3, axis: 'x' | 'z', amount: number, radius: number, height: number, result: MoveResult,
  ): void {
    if (amount === 0) return;
    pos[axis] += amount;
    let blocks = this.grid.orderedAround(pos.x, pos.z, radius, 0);
    for (let i = 0; i < blocks.length; i++) {
      const { collider, order } = blocks[i];
      const { box } = collider;
      if (!overlapsXZ(box, pos.x, pos.z, radius)) continue;
      const bodyBottom = pos.y + STEP_HEIGHT;
      if (box.max.y <= bodyBottom || box.min.y >= pos.y + height) continue;
      pushOut(pos, box, radius);
      result.wall = collider;
      // A deep push can carry the body among other boxes: look again where it stands now.
      blocks = this.grid.orderedAround(pos.x, pos.z, radius, order);
      i = -1;
    }
    // Step up onto low boxes we walked into.
    const floor = this.groundAt(pos.x, pos.z, pos.y, radius);
    if (floor > pos.y && floor - pos.y <= STEP_HEIGHT) pos.y = floor;
  }

  private ceilingAbove(pos: Vector3, radius: number, height: number): number {
    let lowest = Infinity;
    for (const { box } of this.grid.around(pos.x, pos.z, radius)) {
      if (!overlapsXZ(box, pos.x, pos.z, radius)) continue;
      if (box.min.y >= pos.y + height - EPS && box.min.y < lowest) lowest = box.min.y;
    }
    return lowest;
  }
}

function overlapsXZ(box: Box3, x: number, z: number, r: number): boolean {
  return x + r > box.min.x && x - r < box.max.x && z + r > box.min.z && z - r < box.max.z;
}

/** Moves a body that overlaps `box` out through the face it is least deep past (an x or z face). */
function pushOut(pos: Vector3, box: Box3, radius: number): void {
  const depths = [
    pos.x + radius - box.min.x, box.max.x - (pos.x - radius), pos.z + radius - box.min.z, box.max.z - (pos.z - radius),
  ];
  const face = depths.indexOf(Math.min(...depths));
  if (face === 0) pos.x = box.min.x - radius - EPS;
  else if (face === 1) pos.x = box.max.x + radius + EPS;
  else if (face === 2) pos.z = box.min.z - radius - EPS;
  else pos.z = box.max.z + radius + EPS;
}
