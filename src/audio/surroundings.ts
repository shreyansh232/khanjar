// Measures the listener's surroundings with rays through the collision world: is there sky, how far are the walls,
// and is anything solid between the ear and a sound.
import { Ray, Vector3 } from 'three';
import type { Collider, CollisionWorld } from '../core/collision';
import { spaceOf, type Space, type Surroundings } from './acoustics';

/** Rays look no further than this, m. */
const REACH = 25;
const SIDES = 12;
/** Straight up, then a ring leaning out: enough to tell a colonnade from a courtyard. */
const UPWARD = [new Vector3(0, 1, 0), ...[0, 1, 2, 3, 4, 5].map((i) => {
  const turn = (i / 6) * Math.PI * 2;
  return new Vector3(Math.sin(turn) * 0.55, 1, Math.cos(turn) * 0.55).normalize();
})];
const OUTWARD = Array.from({ length: SIDES }, (_, i) => {
  const turn = (i / SIDES) * Math.PI * 2;
  return new Vector3(Math.sin(turn), 0, Math.cos(turn));
});
/** A sound also comes round a wall this much higher or to either side, m. */
const DETOURS = [new Vector3(0, 1.6, 0), new Vector3(1.4, 0, 0), new Vector3(-1.4, 0, 0), new Vector3(0, 0, 1.4), new Vector3(0, 0, -1.4)];

const ray = new Ray();
const hit = new Vector3();
const from = new Vector3();
const to = new Vector3();

export function measure(colliders: readonly Collider[], at: Vector3): Surroundings {
  const near = colliders.filter(({ box }) => box.distanceToPoint(at) < REACH);
  const reach = (direction: Vector3): number => {
    ray.set(at, direction);
    return near.reduce((d, { box }) => Math.min(d, box.containsPoint(at) ? d : ray.intersectBox(box, hit)?.distanceTo(at) ?? d), REACH);
  };
  const walls = OUTWARD.map(reach);
  const above = UPWARD.map(reach);
  const across = walls.slice(0, SIDES / 2).map((d, i) => d + walls[i + SIDES / 2]);
  return {
    sky: above.filter((d) => d >= REACH).length / above.length,
    width: walls.reduce((a, b) => a + b, 0) / walls.length,
    narrow: Math.min(...across),
    ceiling: above[0],
  };
}

export const spaceAt = (colliders: readonly Collider[], at: Vector3): Space => spaceOf(measure(colliders, at));

/** 0..1: how open the way from `ear` to a sound is. A clear line is 1; round one corner is something; solid is 0. */
export function openness(collision: CollisionWorld, ear: { x: number; y: number; z: number }, sound: { x: number; y: number; z: number }): number {
  from.set(ear.x, ear.y, ear.z);
  to.set(sound.x, sound.y + 0.4, sound.z);
  if (collision.lineOfSight(from, to)) return 1;
  const ways = DETOURS.filter((d) => collision.lineOfSight(from, hit.copy(to).add(d)));
  return (ways.length / DETOURS.length) * 0.8;
}
