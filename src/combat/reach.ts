// Who a blade can reach: someone in front at arm's length, or someone below to leap down onto
// from a roof or mid-air.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { Player } from '../core/types';
import { STRIKE_RANGE } from '../game/rules';
import { LEAP } from '../player/actions';
import type { Victim } from './arena';

/** Half-angle of the arc in front of Arman that a strike prefers, radians. */
const STRIKE_ARC = Math.PI / 3;
/** Line-of-sight checks run between chests, not feet. */
const CHEST = 1.2;

/** Bodies more than this far apart vertically are out of arm's reach (a plank above the street), m. */
const MAX_REACH_HEIGHT = 1;

/** How far ahead of his feet the drop has to be for Arman to count as standing at an edge, m. */
const EDGE = 1;

/** Scratch points: these run every frame. */
const EYE = new Vector3();
const CHEST_POINT = new Vector3();

/** The closest living person within arm's reach (same level, no wall between), preferring whoever Arman is facing. */
export function victimInReach(player: Player, living: readonly Victim[], collision: CollisionWorld): Victim | null {
  const me = player.position;
  EYE.copy(me).y += CHEST;
  let ahead: Victim | null = null;
  let aheadDistance: number = STRIKE_RANGE;
  let anyone: Victim | null = null;
  let anyDistance: number = STRIKE_RANGE;
  for (const v of living) {
    const distance = Math.hypot(v.position.x - me.x, v.position.z - me.z);
    if (distance > STRIKE_RANGE || Math.abs(v.position.y - me.y) > MAX_REACH_HEIGHT) continue;
    CHEST_POINT.copy(v.position).y += CHEST;
    if (!collision.lineOfSight(EYE, CHEST_POINT)) continue;
    if (distance <= anyDistance) {
      anyone = v;
      anyDistance = distance;
    }
    if (distance <= aheadDistance && inFront(player, v.position)) {
      ahead = v;
      aheadDistance = distance;
    }
  }
  return ahead ?? anyone;
}

/**
 * Whoever is in front of the player within `reachOf(victim)` (never someone beside or behind him), same level,
 * nothing between: the one the strike prompt may offer. Closest wins.
 */
export function victimAhead(
  player: Player, living: readonly Victim[], collision: CollisionWorld, reachOf: (v: Victim) => number,
): Victim | null {
  const me = player.position;
  EYE.copy(me).y += CHEST;
  let best: Victim | null = null;
  let bestDistance = Infinity;
  for (const v of living) {
    const distance = Math.hypot(v.position.x - me.x, v.position.z - me.z);
    if (distance > reachOf(v) || distance >= bestDistance || Math.abs(v.position.y - me.y) > MAX_REACH_HEIGHT) continue;
    if (!inFront(player, v.position)) continue;
    CHEST_POINT.copy(v.position).y += CHEST;
    if (!collision.lineOfSight(EYE, CHEST_POINT)) continue;
    best = v;
    bestDistance = distance;
  }
  return best;
}

/** Someone below a player who is up on a roof or in the air, close and visible enough to leap onto. */
export function victimBelow(player: Player, living: readonly Victim[], collision: CollisionWorld): Victim | null {
  if (!(player.onRoof || player.mode === 'air')) return null;
  const eye = EYE.copy(player.position);
  eye.y += CHEST;
  let best: Victim | null = null;
  let bestDistance: number = LEAP.reach;
  for (const v of living) {
    const drop = player.position.y - v.position.y;
    if (drop < LEAP.minDrop || drop > LEAP.maxDrop) continue;
    const distance = Math.hypot(v.position.x - player.position.x, v.position.z - player.position.z);
    if (distance > bestDistance || (v.bystander && !perchedOver(player, v.position, collision))) continue;
    if (!collision.lineOfSight(eye, CHEST_POINT.copy(v.position).setY(v.position.y + CHEST))) continue;
    best = v;
    bestDistance = distance;
  }
  return best;
}

/** Stood (not leaping past) at the edge on the side `below` is on. */
function perchedOver(player: Player, below: Vector3, collision: CollisionWorld): boolean {
  if (player.mode !== 'ground' || !player.onRoof) return false;
  const { x, y, z } = player.position;
  const gap = Math.hypot(below.x - x, below.z - z) || 1;
  const ahead = collision.groundAt(x + ((below.x - x) / gap) * EDGE, z + ((below.z - z) / gap) * EDGE, y);
  return y - ahead >= LEAP.minDrop;
}

function inFront(player: Player, point: Vector3): boolean {
  const heading = Math.atan2(point.x - player.position.x, point.z - player.position.z);
  const diff = Math.atan2(Math.sin(heading - player.yaw), Math.cos(heading - player.yaw));
  return Math.abs(diff) <= STRIKE_ARC;
}
