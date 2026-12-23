// Who a blade can reach and whom it is meant for: someone at arm's length, or someone below to leap
// down onto from a roof or mid-air.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { Player } from '../core/types';
import { STRIKE_RANGE } from '../game/rules';
import { LEAP } from '../player/actions';
import type { Victim } from './arena';
import { type Intent, offAim, pickLock } from './targeting';

/** Half-angle of the arc in front of Arman that a strike prefers, radians. */
const STRIKE_ARC = Math.PI / 3;
/** A passer-by is struck only by a man facing him, and close: a crowd is not a target list, m. */
const BYSTANDER_REACH = 1.3;
/** The mark gives way to a passer-by only when the player is this far turned from him, and this near to the other. */
const TURNED_FROM = Math.PI / 3;
const TURNED_TO = Math.PI / 6;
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
  const near = living.filter((v) => withinArm(player, v, collision, STRIKE_RANGE));
  return nearest(player, near.filter((v) => inFront(player, v.position))) ?? nearest(player, near);
}

/**
 * Whom a strike from the ground outside a fight would hit, and so whom the ring and the prompt name. The mark at arm's
 * length comes first: a guard has to beat him by the score of a fight, and a passer-by is taken only when the player is
 * clearly turned to him. With no mark there: whoever is in front, else an armed man beside or behind.
 */
export function victimAtHand(
  player: Player, living: readonly Victim[], marks: readonly Victim[], collision: CollisionWorld, intent: Intent,
  held: Victim | null,
): Victim | null {
  const near = living.filter((v) => withinArm(player, v, collision, v.bystander ? BYSTANDER_REACH : STRIKE_RANGE));
  const inView = near.filter((v) => inFront(player, v.position));
  const mark = near.find((v) => marks.includes(v));
  if (!mark) return nearest(player, inView) ?? nearest(player, near.filter((v) => !v.bystander));
  const chosen = markOrGuard(player, intent, mark, near.filter((v) => v !== mark && !v.bystander), held);
  const heading = intent.aim ?? player.yaw;
  const off = (v: Victim): number => offAim(player.position, heading, v.position);
  if (off(chosen) <= TURNED_FROM) return chosen;
  return nearest(player, near.filter((v) => v.bystander && off(v) <= TURNED_TO)) ?? chosen;
}

/** The mark against the guards in reach, scored as in a fight. */
function markOrGuard(player: Player, intent: Intent, mark: Victim, guards: readonly Victim[], held: Victim | null): Victim {
  const candidates = [mark, ...guards].map((v, id) => ({ id, x: v.position.x, z: v.position.z }));
  const current = held ? [mark, ...guards].indexOf(held) : -1;
  const id = pickLock(player.position, intent, candidates, current < 0 ? null : current, STRIKE_RANGE);
  return [mark, ...guards][id ?? 0];
}

/** Alive is the caller's business: same level, near enough, and no wall between. */
function withinArm(player: Player, v: Victim, collision: CollisionWorld, reach: number): boolean {
  const me = player.position;
  const distance = Math.hypot(v.position.x - me.x, v.position.z - me.z);
  if (distance > reach || Math.abs(v.position.y - me.y) > MAX_REACH_HEIGHT) return false;
  EYE.copy(me).y += CHEST;
  CHEST_POINT.copy(v.position).y += CHEST;
  return collision.lineOfSight(EYE, CHEST_POINT);
}

function nearest(player: Player, people: readonly Victim[]): Victim | null {
  const me = player.position;
  const distance = (v: Victim): number => Math.hypot(v.position.x - me.x, v.position.z - me.z);
  return people.reduce<Victim | null>((best, v) => (!best || distance(v) < distance(best) ? v : best), null);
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
