// A quarry a hunter cannot walk to (up on a roof): where to stand back and watch him, and, once he is out of
// sight, which streets round the building to search.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { FiringSpot } from './firingSpot';
import { distanceXZ, type P2 } from './geometry';
import type { NavGrid, NavPoint } from './navGrid';
import { type Goal, LEVEL_TOLERANCE } from './pathSearch';

/** A vantage this far out from the wall under the quarry is best, m. */
const NEAR_WALL = 5;
const FAR_WALL = 9;
/** Rings round the quarry tried for a vantage, m (all within sight range). */
const RINGS = [6, 8, 10, 12, 14, 16];
const BEARINGS = 16;
/** Hunters keep this far from one another's vantage, m. */
const APART = 2.5;
/** What a spot with no view of him loses by it: still worth standing back to, if nowhere sees him. */
const BLIND_PENALTY = 20;
const EYE = 1.6;
const CHEST = 1.2;
/** A quarry who has moved this far from where the vantage was chosen gets a new one, m. */
const MOVED = 3;
/** How often a hunter who cannot see him from his vantage looks for a better one, s. */
const REPICK_SECONDS = 2;
/** Radius of the streets searched round the building, m, and the turn between one spot and the next. */
const SWEEP_RINGS = [8, 11, 6, 14];
const SWEEP_TURN = 2.1;

const FROM = new Vector3();
const TO = new Vector3();

export interface Ground {
  readonly collision: CollisionWorld;
  readonly grid: NavGrid;
}

export interface Vantage extends NavPoint {
  /** The quarry can be seen from here. */
  readonly sighted: boolean;
}

/** Hunters who share places out between them: vantages to watch from, spots to shoot from. */
export class Posse {
  readonly claims = new Map<Standoff, NavPoint>();
  readonly firing = new Map<FiringSpot, NavPoint>();
}

export class Standoff {
  /** Where the quarry was when the way to him proved shut; null while he can be chased. */
  quarry: NavPoint | null = null;
  /** Where to watch him from. */
  spot: Vantage | null = null;
  private repickIn = 0;

  constructor(private readonly posse: Posse) {}

  /** True while standing off is still the thing to do about a quarry now at `at`, for a hunter at `from`. */
  holds(at: Goal, from: NavPoint): boolean {
    if (!this.quarry) return false;
    const y = at.y ?? from.y;
    if (y - from.y > LEVEL_TOLERANCE) return true;
    // Once he has come down he can be chased, however close to where he was.
    return this.quarry.y - y <= LEVEL_TOLERANCE && distanceXZ(at, this.quarry) < MOVED;
  }

  begin(ground: Ground, at: Goal, from: NavPoint): void {
    this.quarry = { x: at.x, y: at.y ?? from.y, z: at.z };
    this.repickIn = REPICK_SECONDS;
    this.claim(vantage(ground, from, this.quarry, this.taken()));
  }

  /** Keeps the vantage good: a new one when he has moved on, or (now and then) a better one if it cannot see. */
  update(dt: number, ground: Ground, at: Goal, from: NavPoint): void {
    this.repickIn -= dt;
    if (!this.quarry) return;
    if (distanceXZ(at, this.quarry) > MOVED) return this.begin(ground, at, from);
    if (this.repickIn > 0 || (this.spot && sees(ground.collision, this.spot, this.quarry))) return;
    this.repickIn = REPICK_SECONDS;
    const better = vantage(ground, from, this.quarry, this.taken());
    if (better?.sighted) this.claim(better);
  }

  lift(): void {
    this.quarry = null;
    this.spot = null;
    this.posse.claims.delete(this);
  }

  private taken(): NavPoint[] {
    return [...this.posse.claims].filter(([owner]) => owner !== this).map(([, spot]) => spot);
  }

  private claim(spot: Vantage | null): void {
    this.spot = spot;
    if (spot) this.posse.claims.set(this, spot);
    else this.posse.claims.delete(this);
  }
}

/** The best place on `from`'s level to watch `quarry`: out from his wall, not already taken, in view if any is. */
export function vantage(ground: Ground, from: NavPoint, quarry: NavPoint, taken: readonly P2[]): Vantage | null {
  let best: Vantage | null = null;
  let bestScore = Infinity;
  for (const ring of RINGS) {
    for (let i = 0; i < BEARINGS; i++) {
      const angle = (i / BEARINGS) * Math.PI * 2;
      const spot = standing(ground.grid, quarry.x + Math.sin(angle) * ring, quarry.z + Math.cos(angle) * ring, from.y);
      if (!spot || taken.some((t) => distanceXZ(t, spot) < APART)) continue;
      const out = wallDistance(ground.grid, spot, quarry);
      const off = Math.max(0, NEAR_WALL - out) + (out === Infinity ? 0 : Math.max(0, out - FAR_WALL));
      let score = off * 4 + distanceXZ(from, spot) * 0.3;
      if (score >= bestScore) continue;
      const sighted = sees(ground.collision, spot, quarry);
      if (!sighted) score += BLIND_PENALTY;
      if (score < bestScore) {
        best = { ...spot, sighted };
        bestScore = score;
      }
    }
  }
  return best;
}

/** The `leg`th place to look for a quarry last seen at `around`: a street round the building, on `level`. */
export function sweepSpot(grid: NavGrid, around: P2, level: number, hunter: number, leg: number): NavPoint | null {
  const angle = hunter * 2.4 + leg * SWEEP_TURN;
  for (const ring of SWEEP_RINGS) {
    const spot = standing(grid, around.x + Math.sin(angle) * ring, around.z + Math.cos(angle) * ring, level);
    if (spot) return spot;
  }
  return null;
}

/** (x, z) as a place to stand on the floor at `level`, or null. */
function standing(grid: NavGrid, x: number, z: number, level: number): NavPoint | null {
  const y = grid.step(x, z, level);
  return y === null || Math.abs(y - level) > 0.5 ? null : { x, y, z };
}

function sees(collision: CollisionWorld, spot: NavPoint, quarry: NavPoint): boolean {
  FROM.set(spot.x, spot.y + EYE, spot.z);
  TO.set(quarry.x, quarry.y + CHEST, quarry.z);
  return collision.lineOfSight(FROM, TO);
}

/** How far from `spot` toward the quarry a body can walk before something stops it (Infinity: nothing does). */
function wallDistance(grid: NavGrid, spot: NavPoint, quarry: P2): number {
  const total = distanceXZ(spot, quarry);
  let y: number | null = spot.y;
  for (let d = 0.5; d < total; d += 0.5) {
    y = grid.step(spot.x + ((quarry.x - spot.x) * d) / total, spot.z + ((quarry.z - spot.z) * d) / total, y);
    if (y === null) return d;
  }
  return Infinity;
}
