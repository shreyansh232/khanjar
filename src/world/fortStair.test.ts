// The north stair against the player's real body: up it and round its landing, and never out through a rail.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { PlayerBody } from '../player/body';
import { MOVE } from '../player/locomotion';
import { addLayoutColliders } from './colliders';
import { RAMPART } from './fortLayout';
import { NORTH_STAIR } from './fortStair';

const world = new CollisionWorld();
addLayoutColliders(world);
const DT = 1 / 60;
const { a, b, landing, startX } = NORTH_STAIR;
const [midA, midB] = [(a.z0 + a.z1) / 2, (b.z0 + b.z1) / 2];

/** Walks straight from waypoint to waypoint; false as soon as one is not reached in ten seconds. */
function walk(body: PlayerBody, way: ReadonlyArray<readonly [number, number]>): boolean {
  return way.every(([x, z]) => {
    for (let i = 0; i < 600; i++) {
      const [dx, dz] = [x - body.position.x, z - body.position.z];
      const left = Math.hypot(dx, dz);
      if (left < 0.15) return true;
      body.step(DT, { x: (dx / left) * MOVE.walkSpeed, z: (dz / left) * MOVE.walkSpeed }, 20);
    }
    return false;
  });
}

describe('the north stair', () => {
  it('takes a walking man up flight A, round the flat landing and up flight B to the walk', () => {
    const body = new PlayerBody(new Vector3(startX + 0.8, 0, midA), world);
    expect(walk(body, [[(landing.x0 + landing.x1) / 2, midA]])).toBe(true);
    expect(body.position.y).toBeCloseTo(landing.y);
    expect(walk(body, [[(landing.x0 + landing.x1) / 2, midB]])).toBe(true);
    expect(body.position.y).toBeCloseTo(landing.y);
    expect(walk(body, [[landing.x1 + 8.3, midB]])).toBe(true);
    expect(body.position.y).toBeCloseTo(RAMPART);
  });

  const middle = (landing.x0 + landing.x1) / 2;
  const onA = (x: number): number => Math.ceil((startX - x) / 0.5) * 0.4;
  const onB = (x: number): number => landing.y + Math.ceil((x - landing.x1) / 0.5) * 0.4;
  it.each([
    ['the south rail of the landing', middle, landing.y, midA, 0, -1],
    ['the west rail of the landing, by flight A', middle, landing.y, midA, -1, 0],
    ['the west rail of the landing, by flight B', middle, landing.y, midB, -1, 0],
    ['the open side of flight A', -94.3, onA(-94.3), midA, 0, -1],
    ['the rail between the flights, high on flight B', -92.3, onB(-92.3), midB, 0, -1],
  ])('does not let him walk through %s', (_name, x, y, z, wayX, wayZ) => {
    const body = new PlayerBody(new Vector3(x, y + 0.05, z), world);
    for (let i = 0; i < 180; i++) body.step(DT, { x: wayX * MOVE.walkSpeed, z: wayZ * MOVE.walkSpeed }, 20);
    expect(body.position.y).toBeGreaterThan(y - 0.01);
    expect(Math.hypot(body.position.x - x, body.position.z - z)).toBeLessThan(2.1);
  });
});
