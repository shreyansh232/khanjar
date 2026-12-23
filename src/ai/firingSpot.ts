// Where a posted archer walks to for a shot: a spot near his post, on his own level, with a clear line from his
// eye to the quarry's chest (usually up at the parapet). A few candidates are tried each frame, nearest first.
import { Vector3 } from 'three';
import { RANGED } from '../combat/tuning';
import { distanceXZ } from './geometry';
import type { NavPoint } from './navGrid';
import type { Goal } from './pathSearch';
import type { Ground } from './standoff';

/** How far from his post an archer will go for a shot, and how finely that ground is tried, m. */
const REACH = 7;
const SPACING = 0.5;
const TRIED_PER_FRAME = 10;
/** A spot is kept until the quarry has been hidden from it this long, s. */
const BLIND_SECONDS = 1;
/** Archers keep this far from one another, m. */
const APART = 1.6;
/** Where the arrow leaves and what it is aimed at, above the feet, m. */
const BOW_EYE = 1.45;
const CHEST = 1.2;
const SAME_FLOOR = 0.5;

/** Offsets round a post, nearest first. */
const OFFSETS: readonly (readonly [number, number])[] = (() => {
  const offsets: [number, number][] = [];
  const n = Math.floor(REACH / SPACING);
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) if (Math.hypot(i, j) <= n) offsets.push([i * SPACING, j * SPACING]);
  }
  return offsets.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
})();

const FROM = new Vector3();
const TO = new Vector3();

export class FiringSpot {
  private spot: NavPoint | null = null;
  private next = 0;
  private blindFor = 0;

  /** `claims` are the spots the other archers hold. */
  constructor(private readonly claims: Map<FiringSpot, NavPoint>) {}

  /** The spot to shoot `quarry` from for an archer posted at `post`, or null while none is known. */
  update(dt: number, ground: Ground, post: NavPoint, quarry: Goal): NavPoint | null {
    const mark = { x: quarry.x, y: quarry.y ?? 0, z: quarry.z };
    if (this.spot) {
      this.blindFor = sees(ground, this.spot, mark) ? 0 : this.blindFor + dt;
      if (this.blindFor < BLIND_SECONDS) return this.spot;
      this.release();
    }
    for (let tried = 0; tried < TRIED_PER_FRAME; tried++) {
      const [dx, dz] = OFFSETS[this.next];
      this.next = (this.next + 1) % OFFSETS.length;
      const spot = this.usable(ground, post, post.x + dx, post.z + dz, mark);
      if (spot) return this.claim(spot);
      if (this.next === 0) break;
    }
    return null;
  }

  release(): void {
    this.spot = null;
    this.next = 0;
    this.blindFor = 0;
    this.claims.delete(this);
  }

  private claim(spot: NavPoint): NavPoint {
    this.claims.set(this, spot);
    return (this.spot = spot);
  }

  /** (x, z) as a firing spot: on the post's floor, walkable from it, in range, free, and with a clear shot. */
  private usable(ground: Ground, post: NavPoint, x: number, z: number, mark: NavPoint): NavPoint | null {
    const range = Math.hypot(mark.x - x, mark.z - z);
    if (range < RANGED.archer.minRange || range > RANGED.archer.maxRange) return null;
    for (const [owner, taken] of this.claims) if (owner !== this && distanceXZ(taken, { x, z }) < APART) return null;
    const y = ground.grid.walk(post, x, z);
    if (y === null || Math.abs(y - post.y) > SAME_FLOOR) return null;
    const spot = { x, y, z };
    return sees(ground, spot, mark) ? spot : null;
  }
}

function sees(ground: Ground, spot: NavPoint, mark: NavPoint): boolean {
  FROM.set(spot.x, spot.y + BOW_EYE, spot.z);
  TO.set(mark.x, mark.y + CHEST, mark.z);
  return ground.collision.lineOfSight(FROM, TO);
}
