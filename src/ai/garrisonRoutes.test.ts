// A roused garrison gets from every post to the palace court and back, down the stair and past the towers. Rails
// made solid at the stair's foot once left the rampart guards no way down that the planner could find.
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { RAMPART } from '../world/fortLayout';
import { FORT_PLAN } from '../world/fortPlan';
import { Body } from './body';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const ctx = { camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
const STEP = 1 / 30;
const SPEED = 4;
const COURT = new Vector3(-140, 0, 3);
/** Every end of every round that is not a bowman's, at the height it is walked. */
const POSTS = FORT_PLAN.patrols.filter((p) => p.role !== 'archer').flatMap(({ points, level }) => points.map(([x, z]) => new Vector3(x, level, z)));
/** Metres each of the POSTS walked to within 10 m of the court before the towers and the stair's rails were solid. */
const BEFORE = [63, 69, 61, 66, 78, 97, 40, 38, 14, 15, 158, 171, 9, 9, 1, 0, 0, 0, 4, 1, 2, 2, 36, 27];

const world = new CollisionWorld();
addLayoutColliders(world);

/** Walks a guard from `from` until within `near` m of `to`; the metres walked, or Infinity if he never comes. */
function walk(from: Vector3, to: Vector3, near: number): number {
  const body = new Body(ctx, 'guard', 1);
  body.place(from.x, from.z, 0, from.y);
  const last = body.position.clone();
  let walked = 0;
  for (let t = 0; t < 90; t += STEP) {
    if (body.position.distanceTo(to) < near) return walked;
    pathfinderFor(world).tick();
    body.fall(world, STEP);
    body.navigate(world, to, SPEED, STEP);
    walked += Math.hypot(body.position.x - last.x, body.position.z - last.z);
    last.copy(body.position);
  }
  return Infinity;
}

const named = (p: Vector3) => `${p.x}, ${p.y}, ${p.z}`;

describe('a roused garrison', () => {
  it('comes to the court from every post, hardly farther than it had to before', () => {
    expect(POSTS).toHaveLength(BEFORE.length);
    const late = POSTS.flatMap((post, i) => {
      const walked = walk(post, COURT, 10);
      return walked <= BEFORE[i] * 1.05 + 1 ? [] : [`${named(post)}: ${walked.toFixed(0)} m, was ${BEFORE[i]} m`];
    });
    expect(late).toEqual([]);
  }, 60_000);

  it('gets back up from the court to every post on the wall walk', () => {
    const above = POSTS.filter((post) => post.y === RAMPART);
    expect(above.length).toBeGreaterThan(0);
    expect(above.filter((post) => walk(COURT, post, 1.5) === Infinity).map(named)).toEqual([]);
  }, 60_000);
});
