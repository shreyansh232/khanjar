// Axis-aligned box collision for an upright body. The whole bazaar is boxes
// (buildings, planks, stalls), so this replaces a physics engine.
import { Box3, Ray, Vector3 } from 'three';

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

export class CollisionWorld {
  readonly colliders: Collider[] = [];

  add(box: Box3, climbable = false, tag?: string): Collider {
    const collider = { box, climbable, tag };
    this.colliders.push(collider);
    return collider;
  }

  /** Top of the highest surface under (x, z) that is at or below `y + STEP_HEIGHT`. Ground is 0. */
  groundAt(x: number, z: number, y: number, radius = 0): number {
    let best = 0;
    for (const { box } of this.colliders) {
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

  /** True when nothing blocks the straight segment from `a` to `b`. */
  lineOfSight(a: Vector3, b: Vector3): boolean {
    const dir = new Vector3().subVectors(b, a);
    const dist = dir.length();
    if (dist < EPS) return true;
    const ray = new Ray(a, dir.divideScalar(dist));
    const hit = new Vector3();
    for (const { box } of this.colliders) {
      if (box.containsPoint(a) || box.containsPoint(b)) continue;
      if (ray.intersectBox(box, hit) && hit.distanceTo(a) < dist) return false;
    }
    return true;
  }

  private moveHorizontal(
    pos: Vector3, axis: 'x' | 'z', amount: number, radius: number, height: number, result: MoveResult,
  ): void {
    if (amount === 0) return;
    pos[axis] += amount;
    for (const collider of this.colliders) {
      const { box } = collider;
      if (!overlapsXZ(box, pos.x, pos.z, radius)) continue;
      const bodyBottom = pos.y + STEP_HEIGHT;
      if (box.max.y <= bodyBottom || box.min.y >= pos.y + height) continue;
      pos[axis] = amount > 0 ? box.min[axis] - radius - EPS : box.max[axis] + radius + EPS;
      result.wall = collider;
    }
    // Step up onto low boxes we walked into.
    const floor = this.groundAt(pos.x, pos.z, pos.y, radius);
    if (floor > pos.y && floor - pos.y <= STEP_HEIGHT) pos.y = floor;
  }

  private ceilingAbove(pos: Vector3, radius: number, height: number): number {
    let lowest = Infinity;
    for (const { box } of this.colliders) {
      if (!overlapsXZ(box, pos.x, pos.z, radius)) continue;
      if (box.min.y >= pos.y + height - EPS && box.min.y < lowest) lowest = box.min.y;
    }
    return lowest;
  }
}

function overlapsXZ(box: Box3, x: number, z: number, r: number): boolean {
  return x + r > box.min.x && x - r < box.max.x && z + r > box.min.z && z - r < box.max.z;
}
