// Who the khanjar can reach: someone in front at arm's length, or someone below
// to leap down onto from a roof or mid-air.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { Player } from '../core/types';
import { LEAP } from '../player/actions';
import { nearestWithin, STRIKE_RANGE } from './rules';

/** Anyone the khanjar can reach. */
export interface Victim {
  readonly position: Vector3;
  readonly alive: boolean;
  kill(): void;
}

/** Half-angle of the arc in front of Arman that a strike prefers, radians. */
const STRIKE_ARC = Math.PI / 3;
/** Line-of-sight checks run between chests, not feet. */
const CHEST = 1.2;

/** Bodies more than this far apart vertically are out of arm's reach (a plank above the street), m. */
const MAX_REACH_HEIGHT = 1;

/** The closest living person within arm's reach (same level, no wall between), preferring whoever Arman is facing. */
export function victimInReach(player: Player, living: readonly Victim[], collision: CollisionWorld): Victim | null {
  const eye = player.position.clone().setY(player.position.y + CHEST);
  const reachable = living.filter((v) => Math.abs(v.position.y - player.position.y) <= MAX_REACH_HEIGHT
    && collision.lineOfSight(eye, v.position.clone().setY(v.position.y + CHEST)));
  const ahead = reachable.filter((v) => inFront(player, v.position));
  for (const group of [ahead, reachable]) {
    const i = nearestWithin(player.position, group.map((v) => v.position), STRIKE_RANGE);
    if (i >= 0) return group[i];
  }
  return null;
}

/** Someone below a player who is up on a roof or in the air, close and visible enough to leap onto. */
export function victimBelow(player: Player, living: readonly Victim[], collision: CollisionWorld): Victim | null {
  if (!(player.onRoof || player.mode === 'air')) return null;
  const eye = player.position.clone().setY(player.position.y + CHEST);
  let best: Victim | null = null;
  let bestDistance: number = LEAP.reach;
  for (const v of living) {
    const drop = player.position.y - v.position.y;
    if (drop < LEAP.minDrop || drop > LEAP.maxDrop) continue;
    const distance = Math.hypot(v.position.x - player.position.x, v.position.z - player.position.z);
    if (distance > bestDistance) continue;
    if (!collision.lineOfSight(eye, v.position.clone().setY(v.position.y + CHEST))) continue;
    best = v;
    bestDistance = distance;
  }
  return best;
}

function inFront(player: Player, point: Vector3): boolean {
  const heading = Math.atan2(point.x - player.position.x, point.z - player.position.z);
  const diff = Math.atan2(Math.sin(heading - player.yaw), Math.cos(heading - player.yaw));
  return Math.abs(diff) <= STRIKE_ARC;
}
