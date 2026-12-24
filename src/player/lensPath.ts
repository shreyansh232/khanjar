// Where the lens can go: sweeps a small ball from the player's head to the wanted spot, and judges each way round
// the player by how far the arm reaches and what the lens would then be looking at.
import { Ray, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import { ARM_COST, ARM_OPTIONS, CAMERA, LAST_RESORTS } from './cameraTuning';
import type { LensGrid } from './lensGrid';

/** A wall the camera must stay in front of: a point on it, its outward normal, and the relief depth to clear. */
export interface WallPlane { x: number; z: number; nx: number; nz: number; clearance: number }

/** An arm option: swing and lift from `ARM_OPTIONS`, and the shoulder it looks over (+1 right, -1 left, 0 straight behind). */
export interface ArmChoice { swing: number; lift: number; side: number }

export const PLAIN_ARM: Readonly<ArmChoice> = { swing: 0, lift: 0, side: 1 };
const PLAIN_LEFT: Readonly<ArmChoice> = { ...PLAIN_ARM, side: -1 };
/** An option with its score, the length of arm it leaves (m), and whether something would still hide him. */
interface Judged { choice: ArmChoice; score: number; free: number; hidden: boolean }
type Judge = (choice: ArmChoice, toBeat?: number) => Judged;
const SHOULDERS = [1, -1, 0] as const;
/** His head may be inside the edge of drawn scenery (an awning, an arch) by this much without it cutting the arm, m. */
const HEAD_ROOM = 0.45;
/** A ceiling whose edge is this near to him, m, is over his head as far as the lens goes. */
const BESIDE = 0.35;

const LENS = new Vector3();
const CHEST = new Vector3();
const TO_LENS = new Vector3();
const VIEW = new Vector3();
const RAY = new Ray();

/** Pushes `position` out along the wall's normal, at most `room` m, until it is `clearance` in front of the wall plane. */
export function keepInFront(position: Vector3, wall: WallPlane, room = Infinity): void {
  const shortfall = Math.min(room, wall.clearance - ((position.x - wall.x) * wall.nx + (position.z - wall.z) * wall.nz));
  if (shortfall > 0) position.x += wall.nx * shortfall, position.z += wall.nz * shortfall;
}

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

/** The most an option can score: a full arm with nothing in the way; `side` is 1 over the usual shoulder. */
function bestCase(swing: number, lift: number, side: number): number {
  return 1 - Math.abs(swing) * ARM_COST.swing - Math.abs(lift) * ARM_COST.lift
    - (side < 0 ? ARM_COST.otherShoulder : side === 0 ? ARM_COST.noShoulder : 0);
}

/** He is in view, and not just as a face pressed against the lens. */
function showsHim({ hidden, free }: Judged): boolean {
  return !hidden && free >= CAMERA.hemmedIn;
}

export class LensPath {
  /** Colliders within reach of the arm this frame (dozens of sweeps a frame; the world has ~1000 boxes). */
  private readonly near: Collider[] = [];
  /** The last sweep had to leave drawn scenery between the lens and the player. */
  private veiled = false;
  /** He has been out of sight too long: until the usual choice would show him again, seeing him counts above all. */
  lost = false;
  private hidden = false;
  /** The shoulder the lens looks over unless something is in the way: 1 the right, -1 the left. */
  over: 1 | -1 = 1;
  /** Length of arm the option last scored would have, m. */
  private free = 0;
  /** The facade he climbs: the lens is pushed out in front of it, wherever the arm would have put it. */
  private wall: WallPlane | null = null;
  /** Where he stands, and how far a fight leans the lens off the plain arm: options are judged with both. */
  private readonly feet = new Vector3();
  private readonly lean = new Vector3();

  constructor(private readonly world: readonly Collider[], private readonly drawn: LensGrid | null) {}

  /** Before judging or sweeping this frame: collects what is within `reach` of `pivot`. */
  gather(pivot: Vector3, reach: number, feet: Vector3, lean: Vector3, wall: WallPlane | null = null): void {
    this.wall = wall;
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

  /** Where a lens `along` the arm from `pivot` really ends up. */
  lensAt(pivot: Vector3, dir: Vector3, along: number, out: Vector3): Vector3 {
    return this.standClear(out.copy(pivot).addScaledVector(dir, along));
  }

  /** Moves a lens out in front of the facade he climbs, but not into whatever stands before it (a gallery's floor). */
  standClear(lens: Vector3): Vector3 {
    const { wall } = this;
    if (!wall) return lens;
    RAY.origin.copy(lens);
    RAY.direction.set(wall.nx, 0, wall.nz);
    keepInFront(lens, wall, firstHitDistance(RAY, this.near, wall.clearance * 2, CAMERA.lensRadius));
    return lens;
  }

  /**
   * Highest the pivot may ride at (`x`, `z`) over `floor` and still leave the lens room under a ceiling, at most `wanted`.
   * A floor that ends close beside him (a gallery he climbs past) is a ceiling too: the lens would start inside its edge.
   */
  underCeiling(x: number, floor: number, z: number, wanted: number): number {
    RAY.origin.set(x, floor, z);
    RAY.direction.set(0, 1, 0);
    const rise = wanted - floor;
    const above = firstHitDistance(RAY, this.near, rise + CAMERA.ceilingRoom);
    const beside = firstHitDistance(RAY, this.near, above, BESIDE) + BESIDE;
    return floor + Math.min(rise, Math.min(above, beside) - CAMERA.ceilingRoom);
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
  chestHidden(lens: Vector3, feet: Vector3 = this.feet): boolean {
    CHEST.copy(feet).setY(feet.y + CAMERA.chest);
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

  /** Share of a plain arm looking along `yaw` that is free, 0 when cloth, an arch or a wall would cover him or his `rival`. */
  room(pivot: Vector3, yaw: number, pitch: number, length: number, shoulder: number, rival: Vector3): number {
    const distance = this.toLens(yaw, pitch, length, shoulder, TO_LENS);
    const free = this.reach(pivot, TO_LENS, distance);
    this.lensAt(pivot, TO_LENS, free, LENS);
    return this.veiled || this.chestHidden(LENS) || this.chestHidden(LENS, rival) ? 0 : free / distance;
  }

  /**
   * 1 is a full arm with nothing in the way; see ARM_COST for what is taken off. An option that cannot beat `toBeat`
   * even in plain view is not worth the sight line, which costs most: it gets the score it would have if he were seen.
   */
  score(pivot: Vector3, yaw: number, pitchOf: (lift: number) => number, choice: ArmChoice, wanted: number, toBeat = -Infinity): number {
    const pitch = pitchOf(choice.lift);
    const distance = this.toLens(yaw + choice.swing, pitch, wanted, choice.side * CAMERA.shoulder, TO_LENS);
    const free = this.free = this.reach(pivot, TO_LENS, distance);
    this.lensAt(pivot, TO_LENS, free, LENS);
    const flat = Math.cos(pitch);
    VIEW.set(Math.sin(yaw + choice.swing) * flat, -Math.sin(pitch), Math.cos(yaw + choice.swing) * flat);
    const blocked = 1 - this.ahead(LENS, VIEW, free) / free;
    const plainly = bestCase(choice.swing, choice.lift, choice.side * this.over) - (1 - free / distance);
    // Once he is lost, showing him decides (a lens in his face does not); how clean the picture is comes after.
    const clean = this.lost ? plainly - (free < CAMERA.hemmedIn ? ARM_COST.lost : blocked * ARM_COST.lostBlockedView)
      : plainly - (this.veiled ? ARM_COST.veiled : 0) - blocked * ARM_COST.blockedView
        - (free < ARM_COST.closeUpBelow ? ARM_COST.closeUp * (1 - free / ARM_COST.closeUpBelow) : 0);
    this.hidden = clean > toBeat && this.chestHidden(LENS);
    if (!this.hidden) return clean;
    if (this.lost) return plainly - ARM_COST.lost;
    return this.veiled ? clean : clean - ARM_COST.veiled;
  }

  /** The best way round the player. Once he is lost, the usual choice is trusted again only when it would show him. */
  choose(pivot: Vector3, yaw: number, pitchOf: (lift: number) => number, current: ArmChoice, wanted: number): ArmChoice {
    const judge: Judge = (choice, toBeat) => {
      const score = this.score(pivot, yaw, pitchOf, choice, wanted, toBeat);
      return { choice, score, free: this.free, hidden: this.hidden };
    };
    if (this.lost) {
      this.lost = false;
      const usual = this.pick(judge, current);
      if (showsHim(usual)) return usual.choice;
      this.lost = true;
    }
    return this.pick(judge, current).choice;
  }

  /** The best option as things are judged now; the one in use stays unless another is clearly better. */
  private pick(judge: Judge, current: ArmChoice): Judged {
    const inUse = judge(current);
    const plain = judge(this.over === 1 ? PLAIN_ARM : PLAIN_LEFT);
    if (plain.score > 0.9) return plain;
    let best = this.search(ARM_OPTIONS, judge, plain, inUse.score);
    if (best.free < CAMERA.hemmedIn || (this.lost && best.hidden)) best = this.search(LAST_RESORTS, judge, best, inUse.score);
    return inUse.score >= best.score - ARM_COST.hysteresis ? inUse : best;
  }

  /** The best of `options` over either shoulder, if it beats `best`. */
  private search(options: typeof ARM_OPTIONS, judge: Judge, best: Judged, inUse: number): Judged {
    for (const [swing, lift] of options) {
      for (const side of SHOULDERS) {
        // Most options cannot win however clear they are: only a real improvement is worth looking at.
        if (bestCase(swing, lift, side * this.over) <= Math.max(best.score, inUse + ARM_COST.hysteresis)) continue;
        const judged = judge({ swing, lift, side }, best.score);
        if (judged.score > best.score) best = judged;
      }
    }
    return best;
  }
}
