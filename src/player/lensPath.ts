// Where the lens can go: sweeps a small ball from the player's head to the wanted spot, and judges each way round
// the player by how far the arm reaches and what the lens would then be looking at.
import { Ray, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import { ARM_COST, ARM_OPTIONS, CAMERA } from './cameraTuning';
import type { LensGrid } from './lensGrid';

/** An arm option: swing and lift from `ARM_OPTIONS`, and the shoulder it looks over (+1 right, -1 left, 0 straight behind). */
export interface ArmChoice { swing: number; lift: number; side: number }

export const PLAIN_ARM: Readonly<ArmChoice> = { swing: 0, lift: 0, side: 1 };
const SHOULDERS = [1, -1, 0] as const;
/** Drawn scenery this close to the head (he may stand right under an awning) does not cut the arm, m. */
const HEAD_ROOM = 0.45;

const LENS = new Vector3();
const TO_LENS = new Vector3();
const VIEW = new Vector3();
const RAY = new Ray();

/**
 * Distance along `ray` to the first box it enters within `maxDistance`, ignoring boxes the
 * ray starts inside of. Returns `maxDistance` when nothing is hit. `inflate` grows every box.
 */
export function firstHitDistance(ray: Ray, colliders: readonly Collider[], maxDistance: number, inflate = 0): number {
  const { origin: o, direction: d } = ray;
  let nearest = maxDistance;
  for (const { box: { min, max } } of colliders) {
    let enter = 0;
    let leave = nearest;
    let inside = true;
    for (const axis of ['x', 'y', 'z'] as const) {
      const lo = min[axis] - inflate - o[axis];
      const hi = max[axis] + inflate - o[axis];
      if (lo > 0 || hi < 0) inside = false;
      if (Math.abs(d[axis]) < 1e-9) {
        if (lo > 0 || hi < 0) leave = -1;
        continue;
      }
      const a = lo / d[axis];
      const b = hi / d[axis];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    if (!inside && enter <= leave) nearest = enter;
  }
  return nearest;
}

export class LensPath {
  /** Colliders within reach of the arm this frame (dozens of sweeps a frame; the world has ~1000 boxes). */
  private readonly near: Collider[] = [];
  /** The last sweep had to leave drawn scenery between the lens and the player. */
  private veiled = false;

  constructor(private readonly world: readonly Collider[], private readonly drawn: LensGrid | null) {}

  gather(pivot: Vector3, reach: number): void {
    this.near.length = 0;
    for (const c of this.world) {
      if (pivot.x < c.box.min.x - reach || pivot.x > c.box.max.x + reach) continue;
      if (pivot.z < c.box.min.z - reach || pivot.z > c.box.max.z + reach) continue;
      this.near.push(c);
    }
  }

  /** How far a lens-sized ball gets from `pivot` along unit `dir` before it meets something, at most `length`. */
  reach(pivot: Vector3, dir: Vector3, length: number): number {
    RAY.set(pivot, dir);
    const grown = firstHitDistance(RAY, this.near, length, CAMERA.lensRadius);
    // Under a low ceiling the grown box already holds the head and is skipped: then the ceiling itself counts.
    const exact = firstHitDistance(RAY, this.near, grown + CAMERA.lensRadius);
    const solid = Math.min(grown, exact - CAMERA.lensRadius);
    // Cloth and arches give way before the lens is pinned to his head: better a corner of an awning in the picture.
    const scenery = (this.drawn?.hit(pivot, dir, exact, HEAD_ROOM) ?? exact) - CAMERA.lensRadius;
    this.veiled = scenery < Math.min(solid, CAMERA.sceneryYields);
    return Math.max(CAMERA.minDistance, Math.min(solid, Math.max(scenery, CAMERA.sceneryYields)));
  }

  /** Highest the pivot may ride at (`x`, `z`) over `floor` and still leave the lens room under a ceiling, at most `wanted`. */
  underCeiling(x: number, floor: number, z: number, wanted: number): number {
    RAY.origin.set(x, floor, z);
    RAY.direction.set(0, 1, 0);
    const rise = wanted - floor;
    return floor + Math.min(rise, firstHitDistance(RAY, this.near, rise + CAMERA.ceilingRoom) - CAMERA.ceilingRoom);
  }

  /** Clear distance ahead of a lens at `from` looking along unit `dir`, at most `max`. */
  private ahead(from: Vector3, dir: Vector3, max: number): number {
    RAY.set(from, dir);
    const solid = firstHitDistance(RAY, this.near, max);
    return this.drawn?.hit(from, dir, solid) ?? solid;
  }

  /** Unit vector and length from the head to a lens at (`yaw`, `pitch`) round him, `length` back and `shoulder` m to his right. */
  static toLens(yaw: number, pitch: number, length: number, shoulder: number, out: Vector3): number {
    const flat = Math.cos(pitch) * length;
    out.set(-Math.sin(yaw) * flat - Math.cos(yaw) * shoulder, Math.sin(pitch) * length, -Math.cos(yaw) * flat + Math.sin(yaw) * shoulder);
    const distance = out.length();
    out.divideScalar(distance);
    return distance;
  }

  /** 1 is a full arm with nothing in the way; see ARM_COST for what is taken off. */
  score(pivot: Vector3, yaw: number, pitchOf: (lift: number) => number, choice: ArmChoice, wanted: number): number {
    const pitch = pitchOf(choice.lift);
    const distance = LensPath.toLens(yaw + choice.swing, pitch, wanted, choice.side * CAMERA.shoulder, TO_LENS);
    const free = this.reach(pivot, TO_LENS, distance);
    const veil = this.veiled ? ARM_COST.veiled : 0;
    LENS.copy(pivot).addScaledVector(TO_LENS, free);
    const flat = Math.cos(pitch);
    VIEW.set(Math.sin(yaw + choice.swing) * flat, -Math.sin(pitch), Math.cos(yaw + choice.swing) * flat);
    const blocked = 1 - this.ahead(LENS, VIEW, free) / free;
    return free / distance - veil
      - Math.abs(choice.swing) * ARM_COST.swing - Math.abs(choice.lift) * ARM_COST.lift
      - (choice.side < 0 ? ARM_COST.leftShoulder : choice.side === 0 ? ARM_COST.noShoulder : 0)
      - blocked * ARM_COST.blockedView
      - (free < ARM_COST.closeUpBelow ? ARM_COST.closeUp * (1 - free / ARM_COST.closeUpBelow) : 0);
  }

  /** The best way round the player; the one in use stays unless another is clearly better. */
  choose(pivot: Vector3, yaw: number, pitchOf: (lift: number) => number, current: ArmChoice, wanted: number): ArmChoice {
    const plain = this.score(pivot, yaw, pitchOf, PLAIN_ARM, wanted);
    if (plain > 0.9) return PLAIN_ARM;
    let best: ArmChoice = PLAIN_ARM;
    let bestScore = plain;
    for (const [swing, lift] of ARM_OPTIONS) {
      for (const side of SHOULDERS) {
        const choice = { swing, lift, side };
        const score = this.score(pivot, yaw, pitchOf, choice, wanted);
        if (score > bestScore) { best = choice; bestScore = score; }
      }
    }
    return this.score(pivot, yaw, pitchOf, current, wanted) >= bestScore - ARM_COST.hysteresis ? current : best;
  }
}
