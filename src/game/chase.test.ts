// E hammered on the way over the roofs is for the runner and for armed men: never a drop on a passer-by.
import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Victim } from '../combat/arena';
import { victimBelow } from '../combat/reach';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player, PlayerMode } from '../core/types';
import { Chase } from './chase';
import type { CourtRunner } from './courtRunner';

const man = (bystander: boolean, x = 0): Victim => ({ position: new Vector3(x, 0, 1.6), alive: true, bystander, kill: () => undefined });

/** Arman at the edge of a roof, three metres over the street, and the chase with its runner far off. */
function atTheEdge() {
  const collision = new CollisionWorld();
  collision.add(new Box3(new Vector3(-9, -1, -9), new Vector3(9, 0, 9)));
  collision.add(new Box3(new Vector3(-3, 0, -3), new Vector3(3, 3, 0.5)));
  const player = { position: new Vector3(0, 3, 0.3), yaw: 0, mode: 'ground' as PlayerMode, onRoof: true, glance: () => undefined };
  const runner = { ...man(true, 20), update: () => undefined };
  const figure = { body: runner, takeUp: () => undefined } as unknown as CourtRunner;
  const chase = new Chase({ collision } as GameContext, player as unknown as Player, figure, () => undefined);
  const below = (who: Victim) => victimBelow(player as unknown as Player, [who].filter((v) => !chase.spares(v)), collision);
  return { chase, player, runner, below };
}

describe('E on the roofs during the chase', () => {
  it('finds no passer-by to drop onto, but an armed man still', () => {
    const { chase, below } = atTheEdge();
    const passerBy = man(true);
    expect(below(passerBy)).toBe(passerBy);
    chase.begin(true);
    chase.update(0.02, false);
    expect(below(passerBy)).toBeNull();
    const guard = man(false);
    expect(below(guard)).toBe(guard);
  });

  it('never spares the runner himself', () => {
    const { chase, runner } = atTheEdge();
    chase.begin(true);
    chase.update(0.02, false);
    expect(chase.spares(runner)).toBe(false);
  });

  it('holds in mid-air and for as long as a press made there is remembered, then lets the street be', () => {
    const { chase, player } = atTheEdge();
    const passerBy = man(true);
    chase.begin(true);
    Object.assign(player, { onRoof: false, mode: 'air' });
    chase.update(0.02, false);
    expect(chase.spares(passerBy)).toBe(true);
    player.mode = 'ground';
    chase.update(0.3, false);
    expect(chase.spares(passerBy)).toBe(true);
    chase.update(0.3, false);
    expect(chase.spares(passerBy)).toBe(false);
  });
});
