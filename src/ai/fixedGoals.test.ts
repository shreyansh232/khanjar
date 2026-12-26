// Every spot the game sends somebody to by name must be floor he can stand on. One inside stone leaves him running
// against it for good, or worse, finds him a way to the top of it.
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { CLERK_ROAD, COURT, COURT_DOOR } from '../game/clerkRoad';
import { LEADS } from '../game/leads';
import { GATE_FRONT } from '../game/places';
import { runSpot } from '../game/prisoners';
import { searchesAt } from '../game/rouse';
import { addLayoutColliders } from '../world/colliders';
import { FORT_PLAN } from '../world/fortPlan';
import { CROWD_PATHS, GUARD_ROUTES, type Vec2 } from '../world/layout';
import { p2 } from './geometry';
import { NavGrid } from './navGrid';

type Spot = [name: string, x: number, z: number, y: number];

const ground = (name: string, points: readonly Vec2[]): Spot[] => points.map(([x, z], i) => [`${name} ${i}`, x, z, 0]);

const world = new CollisionWorld();
addLayoutColliders(world);
const grid = new NavGrid(world);

const escape = FORT_PLAN.breakoutRoute.map(p2);
const prisonersRun: Spot[] = escape.flatMap((_, leg) => FORT_PLAN.cells.inside.map((_cell, man): Spot => {
  const { x, z } = runSpot(escape, leg, man);
  return [`prisoner ${man}, leg ${leg}`, x, z, 0];
}));

const daftarFront = searchesAt({ at: { x: -156, y: 0, z: 21 }, unseen: false, indoors: true, done: new Set(['backDoor']) }, { x: -146, y: 0, z: 10 });

const SPOTS: readonly Spot[] = [
  ...ground('Mukund’s round', FORT_PLAN.targetRoute),
  ...ground('Mukund’s refuge', FORT_PLAN.targetRefuge),
  ...ground('porters’ road', FORT_PLAN.porterRoute),
  ...ground('safe exit', FORT_PLAN.safeExits),
  ...ground('cell', FORT_PLAN.cells.inside),
  ...FORT_PLAN.patrols.flatMap(({ points, level }, p): Spot[] => points.map(([x, z], i) => [`patrol ${p}, ${i}`, x, z, level])),
  // A post's floor may sit a step above its named level (a pavilion deck), as the garrison finds it.
  ...FORT_PLAN.archerPosts.map(({ x, z, level }, i): Spot => [`archer post ${i}`, x, z, Math.max(level, world.groundAt(x, z, level + 0.6, 0.3))]),
  ...GUARD_ROUTES.flatMap((route, i) => ground(`street guard ${i}`, route)),
  ...CROWD_PATHS.flatMap((path, i) => ground(`crowd path ${i}`, path)),
  // The runner sits on a bale: nobody is sent to where he is.
  ...ground('talker', LEADS.filter((l) => l.reveals !== 'court').flatMap((lead) => lead.speakers.map((speaker) => speaker.at))),
  ...ground('the clerk’s road', CLERK_ROAD.waypoints.map((w) => w.at)),
  ...ground('the clerk’s doorway', CLERK_ROAD.doorways),
  ...ground('the courtyard', [COURT.clerk, COURT.wallFoot, [COURT_DOOR.at.x, COURT_DOOR.at.z]]),
  ...prisonersRun,
  // The mission stands him 1.1 m to the side of the desk, and he walks back there after a fright.
  ['the munshi’s place', FORT_PLAN.daftar.desk[0] + 1.1, FORT_PLAN.daftar.desk[1], 0],
  ['the front of the daftar', daftarFront.x, daftarFront.z, daftarFront.y],
  ['the gate, when the cells are opened', GATE_FRONT.x, GATE_FRONT.z, 0],
];

describe('every fixed destination', () => {
  it('is free floor at its own height', () => {
    const blocked = SPOTS.filter(([, x, z, y]) => grid.step(x, z, y) === null).map(([name, x, z, y]) => `${name} (${x}, ${y}, ${z})`);
    expect(blocked).toEqual([]);
  });
});
