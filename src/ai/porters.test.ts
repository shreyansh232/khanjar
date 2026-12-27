import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { FORT_PLAN } from '../world/fortPlan';
import type { Vec2 } from '../world/layout';
import { distanceXZ } from './geometry';
import { pathfinderFor } from './pathfinder';
import { newWalker, Porters, turnBack, walkAlong } from './porters';
import { PLAYER_SPACE } from './separation';

const ROUTE: readonly Vec2[] = [[0, 0], [10, 0], [10, 10]];

describe('walkAlong', () => {
  it('walks the route end to end, waits, and comes back', () => {
    const w = newWalker(ROUTE);
    let t = 0;
    while (w.index < 2 && t < 60) { walkAlong(w, ROUTE, 2, 3, 0.1); t += 0.1; }
    expect(w.at.x).toBeCloseTo(10);
    expect(w.at.z).toBeCloseTo(10);
    expect(w.waiting).toBeGreaterThan(0);
    expect(w.direction).toBe(-1);
    expect(walkAlong(w, ROUTE, 2, 3, 0.5)).toBe(false);
    for (let i = 0; i < 100; i++) walkAlong(w, ROUTE, 2, 3, 0.2);
    expect(w.at.z).toBeLessThan(10);
  });

  it('heads along the leg it is on', () => {
    const w = newWalker(ROUTE);
    walkAlong(w, ROUTE, 2, 3, 0.1);
    expect(w.heading).toBeCloseTo(Math.PI / 2);
  });
});

describe('turnBack', () => {
  it('goes back along the same leg it was walking, without cutting the corner', () => {
    const w = newWalker(ROUTE);
    for (let i = 0; i < 70; i++) walkAlong(w, ROUTE, 2, 3, 0.1);
    expect(w.at.z).toBeGreaterThan(1);
    turnBack(w, ROUTE);
    for (let i = 0; i < 100; i++) walkAlong(w, ROUTE, 2, 3, 0.1);
    expect(w.at.z).toBeCloseTo(0);
  });
});

describe('Porters', () => {
  const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, shoulder: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
  const ctx = {
    collision: new CollisionWorld(), camera: new PerspectiveCamera(), scene: { add: () => undefined },
    characters: { create: character },
  } as unknown as GameContext;
  const road: readonly Vec2[] = [[0, 0], [0, 40]];
  const step = 1 / 60;

  it('walk round a man standing on their road, and all get past him', () => {
    const porters = new Porters(ctx, road, 1);
    const man = { position: new Vector3(-0.5, 0, 8), space: PLAYER_SPACE };
    let closest = Infinity;
    for (let t = 0; t < 30; t += step) {
      porters.update(step, [man]);
      for (const p of porters.positions) closest = Math.min(closest, distanceXZ(p, man.position));
    }
    expect(closest).toBeGreaterThan(0.6);
    for (const p of porters.positions) expect(p.z).toBeGreaterThan(12);
  });

  it('turn back and hurry from violence ahead of them, then carry on', () => {
    const porters = new Porters(ctx, road, 1);
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += step) porters.update(step, []);
    };
    run(10);
    const [before] = porters.positions.map((p) => p.z);
    porters.scare({ x: 0, z: before + 6 }, 12);
    run(3);
    expect(porters.positions[0].z).toBeLessThan(before - 5);
    run(30);
    expect(porters.positions[0].z).toBeGreaterThan(before);
  });
});

describe('the porters on their road into the fort', () => {
  it('never walk on the spot against something that stands by it', () => {
    const collision = new CollisionWorld();
    addLayoutColliders(collision);
    const anims = new Map<Object3D, string>();
    const character = () => {
      const root = new Object3D();
      return { root, play: (name: string) => anims.set(root, name), matchSpeed: () => undefined, shoulder: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined };
    };
    const porters = new Porters({ collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext, FORT_PLAN.porterRoute);
    const men = porters.living;
    const stuck: string[] = [];
    // Ground covered, not ground gained: a man changing places as his group turns round ends where he began.
    const marks = men.map((man) => ({ man, last: man.position.clone(), covered: 0, walking: true }));
    const step = 1 / 30;
    // Long enough for both groups to go to the magazine and back.
    for (let frame = 1; frame <= 150 / step; frame++) {
      pathfinderFor(collision).tick();
      porters.update(step, []);
      for (const mark of marks) {
        const { root } = (mark.man as unknown as { character: { root: Object3D } }).character;
        if (anims.get(root) !== 'walk') mark.walking = false;
        mark.covered += mark.man.position.distanceTo(mark.last);
        mark.last.copy(mark.man.position);
        if (frame % 90) continue;
        const { x, z } = mark.man.position;
        if (mark.walking && mark.covered < 0.6) stuck.push(`${x.toFixed(1)}, ${z.toFixed(1)}`);
        mark.covered = 0;
        mark.walking = true;
      }
    }
    expect([...new Set(stuck)]).toEqual([]);
  });
});
