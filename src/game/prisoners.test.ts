import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { p2 } from '../ai/geometry';
import { pathfinderFor } from '../ai/pathfinder';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { FORT_PLAN } from '../world/fortPlan';
import { Prisoners } from './prisoners';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });

function context(...walls: Box3[]): GameContext {
  const collision = new CollisionWorld();
  for (const wall of walls) collision.add(wall);
  return { collision, camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character } } as unknown as GameContext;
}

const run = (prisoners: Prisoners, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) prisoners.update(1 / 60);
};

const box = (x0: number, z0: number, x1: number, z1: number) => new Box3(new Vector3(x0, 0, z0), new Vector3(x1, 3, z1));

describe('Prisoners', () => {
  const escape = [{ x: 10, z: 0 }, { x: 20, z: 0 }];
  const cells = [[0, -2], [0, 0], [0, 2]] as const;

  it('run on without a man who is shut in', () => {
    // The first cell is walled all round.
    const walls = [box(-1, -3.2, 1, -3), box(-1, -1, 1, -0.8), box(-1.2, -3.2, -1, -0.8), box(1, -3.2, 1.2, -0.8)];
    const prisoners = new Prisoners(context(...walls), cells, escape);
    prisoners.release();
    run(prisoners, 12);
    const [shut, ...others] = prisoners.positions;
    expect(shut.x).toBeLessThan(1);
    for (const p of others) expect(p.x).toBeGreaterThan(18);
  });

  it('all get away from the fort’s own cells, down the road and out of sight', () => {
    const ctx = context();
    addLayoutColliders(ctx.collision);
    ctx.collision.remove('fort-cell-door');
    const roots: Object3D[] = [];
    ctx.characters.create = () => {
      const man = character();
      roots.push(man.root);
      return man as unknown as ReturnType<GameContext['characters']['create']>;
    };
    const prisoners = new Prisoners(ctx, FORT_PLAN.cells.inside, FORT_PLAN.breakoutRoute.map(p2));
    prisoners.release();
    for (let t = 0; t < 60; t += 1 / 30) {
      pathfinderFor(ctx.collision).tick();
      prisoners.update(1 / 30);
    }
    const out = prisoners.positions.map((p) => [Math.round(p.x), Math.round(p.z)]);
    expect(roots.map((root) => root.visible), JSON.stringify(out)).toEqual([false, false, false]);
  });

  it('shrink from violence they can see in their cells, and come back when it is quiet', () => {
    const prisoners = new Prisoners(context(), cells, escape);
    const [start] = [prisoners.positions[1].clone()];
    prisoners.scare({ x: 4, z: 0 }, 12);
    run(prisoners, 3);
    expect(prisoners.positions[1].x).toBeLessThan(start.x - 1);
    run(prisoners, 15);
    expect(prisoners.positions[1].distanceTo(start)).toBeLessThan(0.5);
  });
});
