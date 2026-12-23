// Where the lens can go: sweeps a small ball from the player's head to the wanted spot, and judges each way round
// the player by how far the arm reaches and what the lens would then be looking at.
import { Ray, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import { ARM_COST, ARM_OPTIONS, CAMERA, LAST_RESORTS } from './cameraTuning';
import type { LensGrid } from './lensGrid';

/** An arm option: swing and lift from `ARM_OPTIONS`, and the shoulder it looks over (+1 right, -1 left, 0 straight behind). */
export interface ArmChoice { swing: number; lift: number; side: number }

export const PLAIN_ARM: Readonly<ArmChoice> = { swing: 0, lift: 0, side: 1 };
/** An option with its score and the length of arm it leaves, m. */
interface Judged { choice: ArmChoice; score: number; free: number }
const SHOULDERS = [1, -1, 0] as const;
/** His head may be inside the edge of drawn scenery (an awning, an arch) by this much without it cutting the arm, m. */
const HEAD_ROOM = 0.45;

const LENS = new Vector3();
const CHEST = new Vector3();
const TO_LENS = new Vector3();
const VIEW = new Vector3();
const RAY = new Ray();

/**
 * Distance along `ray` to the first box it enters within `maxDistance`, ignoring boxes the
 * ray starts inside of. Returns `maxDistance` when nothing is hit. `inflate` grows every box.
 */
export function firstHitDistance(ray: Ray, colliders: readonly Collider[], maxDistance: number, inflate = 0): number {
  const { origin: o, direction: d } = ray;
  // Runs hundreds of times a frame: the axes are written out, and dividing by a zero direction gives the infinities
  // the slab test needs (the nudge keeps 0/0 out of it).
  const [ix, iy, iz] = [1 / (d.x || 1e-12), 1 / (d.y || 1e-12), 1 / (d.z || 1e-12)];
  let nearest = maxDistance;
  for (let c = 0; c < colliders.length; c++) {
    const { min, max } = colliders[c].box;
    const x0 = (min.x - inflate - o.x) * ix;
    const x1 = (max.x + inflate - o.x) * ix;
    const y0 = (min.y - inflate - o.y) * iy;
    const y1 = (max.y + inflate - o.y) * iy;
    const z0 = (min.z - inflate - o.z) * iz;
    const z1 = (max.z + inflate - o.z) * iz;
    const enter = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1));
    const leave = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
    // Entering behind the start means the ray starts inside (or the box is behind it).
    if (enter > 0 && enter <= leave && enter < nearest) nearest = enter;
  }
  return nearest;
}

/** The most an option can score: a full arm with nothing in the way. */
function bestCase(swing: number, lift: number, side: number): number {
  return 1 - Math.abs(swing) * ARM_COST.swing - Math.abs(lift) * ARM_COST.lift
    - (side < 0 ? ARM_COST.leftShoulder : side === 0 ? ARM_COST.noShoulder : 0);
}

export class LensPath {
  /** Colliders within reach of the arm this frame (dozens of sweeps a frame; the world has ~1000 boxes). */
  private readonly near: Collider[] = [];
  /** The last sweep had to leave drawn scenery between the lens and the player. */
  private veiled = false;
  /** He has been out of sight too long: from now until the plain view shows him again, seeing him counts above all. */
  private lost = false;
  private hidden = false;
  /** Length of arm the option last scored would have, m. */
  private free = 0;
  /** Where he stands, and how far a fight leans the lens off the plain arm: options are judged with both. */
  private readonly feet = new Vector3();
  private readonly lean = new Vector3();

  constructor(private readonly world: readonly Collider[], private readonly drawn: LensGrid | null) {}

  /** Before judging or sweeping this frame: collects what is within `reach` of `pivot`. */
  gather(pivot: Vector3, reach: number, feet: Vector3, lean: Vector3): void {
    this.feet.copy(feet);
    this.lean.copy(lean);
    this.near.length = 0;
    for (const c of this.world) {
      if (pivot.x < c.box.min.x - reach || pivot.x > c.box.max.x + reach) continue;
      if (pivot.z < c.box.min.z - reach || pivot.z > c.box.max.z + reach) continue;
      if (pivot.y < c.box.min.y - reach || pivot.y > c.box.max.y + reach) continue;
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

  /** Tells the path that the lens has not seen him for `seconds`. */
  unseen(seconds: number): void {
    if (seconds > CAMERA.patience) this.lost = true;
  }

  /** Something stands between a lens at `lens` and his chest (the pivot trails behind him, so it is no guide to that). */
  chestHidden(lens: Vector3): boolean {
    CHEST.copy(this.feet).setY(this.feet.y + CAMERA.chest);
    const distance = VIEW.subVectors(lens, CHEST).length();
    VIEW.divideScalar(distance);
    RAY.set(CHEST, VIEW);
    if (firstHitDistance(RAY, this.near, distance) < distance) return true;
    return !!this.drawn && this.drawn.crosses(RAY, distance);
  }

  /** Unit vector and length from the head to a lens at (`yaw`, `pitch`) round him, `length` back and `shoulder` m to his right, in a fight moved by its lean. */
  toLens(yaw: number, pitch: number, length: number, shoulder: number, out: Vector3): number {
    const flat = Math.cos(pitch) * length;
    out.set(-Math.sin(yaw) * flat - Math.cos(yaw) * shoulder, Math.sin(pitch) * length, -Math.cos(yaw) * flat + Math.sin(yaw) * shoulder).add(this.lean);
    const distance = out.length();
    out.divideScalar(distance);
    return distance;
  }

  /** 1 is a full arm with nothing in the way; see ARM_COST for what is taken off. */
  score(pivot: Vector3, yaw: number, pitchOf: (lift: number) => number, choice: ArmChoice, wanted: number): number {
    const pitch = pitchOf(choice.lift);
    const distance = this.toLens(yaw + choice.swing, pitch, wanted, choice.side * CAMERA.shoulder, TO_LENS);
    const free = this.free = this.reach(pivot, TO_LENS, distance);
    LENS.copy(pivot).addScaledVector(TO_LENS, free);
    this.hidden = this.chestHidden(LENS);
    const veil = this.hidden && this.lost ? ARM_COST.lost : this.hidden || this.veiled ? ARM_COST.veiled : 0;
    const flat = Math.cos(pitch);
    VIEW.set(Math.sin(yaw + choice.swing) * flat, -Math.sin(pitch), Math.cos(yaw + choice.swing) * flat);
    const blocked = 1 - this.ahead(LENS, VIEW, free) / free;
    return bestCase(choice.swing, choice.lift, choice.side) - (1 - free / distance) - veil
      - blocked * ARM_COST.blockedView
      - (free < ARM_COST.closeUpBelow ? ARM_COST.closeUp * (1 - free / ARM_COST.closeUpBelow) : 0);
  }

  /** The best way round the player; the one in use stays unless another is clearly better. */
  choose(pivot: Vector3, yaw: number, pitchOf: (lift: number) => number, current: ArmChoice, wanted: number): ArmChoice {
    const judge = (choice: ArmChoice): number => this.score(pivot, yaw, pitchOf, choice, wanted);
    const inUse = judge(current);
    const plain = judge(PLAIN_ARM);
    if (!this.hidden) this.lost = false;
    if (plain > 0.9) return PLAIN_ARM;
    let best: Judged = { choice: PLAIN_ARM, score: plain, free: this.free };
    best = this.search(ARM_OPTIONS, judge, best, inUse);
    if (best.free < CAMERA.hemmedIn) best = this.search(LAST_RESORTS, judge, best, inUse);
    return inUse >= best.score - ARM_COST.hysteresis ? current : best.choice;
  }

  /** The best of `options` over either shoulder, if it beats `best`. */
  private search(options: typeof ARM_OPTIONS, judge: (c: ArmChoice) => number, best: Judged, inUse: number): Judged {
    for (const [swing, lift] of options) {
      for (const side of SHOULDERS) {
        // Most options cannot win however clear they are: only a real improvement is worth looking at.
        if (bestCase(swing, lift, side) <= Math.max(best.score, inUse + ARM_COST.hysteresis)) continue;
        const choice = { swing, lift, side };
        const score = judge(choice);
        if (score > best.score) best = { choice, score, free: this.free };
      }
    }
    return best;
  }
}
