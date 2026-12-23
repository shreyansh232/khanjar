import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { RAMPART, TOWERS } from '../world/fortLayout';
import { Body } from './body';
import { pathfinderFor } from './pathfinder';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const ctx = { camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
const STEP = 1 / 30;
const SPEED = 4;
/** Length of one probing hop, m. */
const HOP = 0.5;

/** The wall meeting a gate tower as the fort builds it: two of the boxes leave a 7 cm crack at x -77.75. */
function crackedJoint(): CollisionWorld {
  const world = new CollisionWorld();
  for (const [x0, z0, x1, z1] of [[-78, -24, -74, -9.2], [-79.3, -7.83, -72.7, -4.97], [-77.43, -9.7, -74.57, -3.1], [-78.52, -8.92, -73.48, -3.88]]) {
    world.add(new Box3(new Vector3(x0, 0, z0), new Vector3(x1, RAMPART, z1)));
  }
  return world;
}

/** A guard stood at `from` on the rampart, after `seconds` of making for `to`. */
function march(world: CollisionWorld, from: readonly number[], to: readonly number[], seconds: number): Body {
  const body = new Body(ctx, 'guard', 1);
  body.place(from[0], from[1], 0, RAMPART);
  const goal = { x: to[0], y: RAMPART, z: to[1] };
  for (let t = 0; t < seconds; t += STEP) {
    pathfinderFor(world).tick();
    body.fall(world, STEP);
    body.navigate(world, goal, SPEED, STEP);
  }
  return body;
}

/** The same, straight at it with no way found round. */
function charge(world: CollisionWorld, from: readonly number[], to: readonly number[], seconds: number): Body {
  const body = new Body(ctx, 'guard', 2);
  body.place(from[0], from[1], 0, RAMPART);
  for (let t = 0; t < seconds; t += STEP) {
    body.fall(world, STEP);
    body.dash(world, { x: to[0], z: to[1] }, SPEED, STEP);
  }
  return body;
}

describe('a crack narrower than a body', () => {
  it('is walked over, and the outer edge beyond it still stops him', () => {
    const body = charge(crackedJoint(), [-77.75, -14], [-77.75, 5], 6);
    expect(body.position.y).toBe(RAMPART);
    // The last box under this line ends at z -3.88.
    expect(body.position.z).toBeGreaterThan(-4.1);
    expect(body.position.z).toBeLessThan(-3.6);
  });

  it('does not let him off a real edge met diagonally', () => {
    const body = charge(crackedJoint(), [-77.75, -14], [-84, -10], 4);
    expect(body.position.y).toBe(RAMPART);
    expect(body.position.x).toBeGreaterThan(-78.2);
  });

  it('is planned across as it is walked', () => {
    const world = crackedJoint();
    const body = march(world, [-77.75, -14], [-77.75, -5], 4);
    expect(body.position.z).toBeGreaterThan(-5.5);
    expect(pathfinderFor(world).balks).toBe(0);
  });
});

/** The rampart's sides, corner to corner: each crosses every joint of wall, tower and gatehouse on the way. */
const RUNS: ReadonlyArray<readonly [string, string]> = [
  ['ft-se', 'ft-ne'], ['ft-sw', 'ft-nw'], ['ft-sw', 'ft-se'], ['ft-nw', 'ft-ne'], ['ft-is', 'ft-in'],
];
/** Metres from the middle of the walk; it is 4 m wide. */
const OFFSETS = [-1.75, -1, 0, 1, 1.75];
/** A run starts this far out from its end towers' centres, clear of the pavilions on top. */
const CLEAR_OF_TOWER = 3;

/**
 * Short hops along the line from `start` to `end`: those the planner calls a clear walk and the body will not
 * make. Hops start every 10 cm, so a fault narrower than the planner's own sampling cannot slip between them.
 */
function refusedHops(world: CollisionWorld, start: Vector3, end: Vector3): string[] {
  const { grid } = pathfinderFor(world);
  const length = start.distanceTo(end);
  const along = end.clone().sub(start).normalize();
  const refused: string[] = [];
  for (let d = 0; d + HOP <= length; d += 0.1) {
    const p = start.clone().addScaledVector(along, d);
    const q = p.clone().addScaledVector(along, HOP);
    const planned = grid.step(p.x, p.z, RAMPART) === null ? null : grid.walk({ x: p.x, y: RAMPART, z: p.z }, q.x, q.z);
    if (planned === null || Math.abs(planned - RAMPART) > 1) continue;
    const body = charge(world, [p.x, p.z], [q.x, q.z], HOP / SPEED + 0.2);
    if (Math.hypot(body.position.x - q.x, body.position.z - q.z) > 0.2) refused.push(`${p.x.toFixed(2)},${p.z.toFixed(2)}`);
  }
  return refused;
}

describe('the fort wall walks', () => {
  const world = new CollisionWorld();
  addLayoutColliders(world);
  const tower = (id: string): Vector3 => {
    const t = TOWERS.find((spec) => spec.id === id)!;
    return new Vector3(t.x, 0, t.z);
  };

  /** The end points of a run, and the sideways step `offset` metres from the middle of the walk. */
  const run = (a: string, b: string) => {
    const along = tower(b).sub(tower(a)).normalize();
    const start = tower(a).addScaledVector(along, CLEAR_OF_TOWER);
    const end = tower(b).addScaledVector(along, -CLEAR_OF_TOWER);
    const side = (offset: number) => new Vector3(-along.z * offset, 0, along.x * offset);
    return { start, end, side };
  };

  it.each(RUNS)('from %s to %s, a body goes wherever the planner sees a clear walk', (a, b) => {
    const { start, end, side } = run(a, b);
    const refused = OFFSETS.flatMap((offset) => [[start, end], [end, start]].flatMap(([from, to]) =>
      refusedHops(world, from.clone().add(side(offset)), to.clone().add(side(offset))).map((at) => `offset ${offset} at ${at}`)));
    expect(refused).toEqual([]);
  }, 30_000);

  it.each(RUNS)('can be walked end to end from %s to %s, anywhere across its width', (a, b) => {
    const { start, end, side } = run(a, b);
    const seconds = start.distanceTo(end) / SPEED + 4;
    const stuck: string[] = [];
    for (const offset of OFFSETS) {
      for (const [from, to] of [[start, end], [end, start]]) {
        const p = from.clone().add(side(offset));
        const q = to.clone().add(side(offset));
        const body = march(world, [p.x, p.z], [q.x, q.z], seconds);
        const left = Math.hypot(body.position.x - q.x, body.position.z - q.z);
        if (left > 1.5 || Math.abs(body.position.y - RAMPART) > 1) {
          stuck.push(`offset ${offset} from ${from.x.toFixed(1)},${from.z.toFixed(1)}: stopped at ${body.position.toArray().map((v) => v.toFixed(2))}`);
        }
      }
    }
    expect(stuck).toEqual([]);
    expect(pathfinderFor(world).balks).toBe(0);
  });
});
