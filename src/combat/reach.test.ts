import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Player, PlayerMode } from '../core/types';
import type { Victim } from './arena';
import { victimBelow } from './reach';

/** A house 5 m high whose east edge is at x = 0, and someone in the street under it. */
const world = new CollisionWorld();
world.add(new Box3(new Vector3(-10, 0, -5), new Vector3(0, 5, 5)));

const arman = (x: number, mode: PlayerMode = 'ground', onRoof = true) =>
  ({ position: new Vector3(x, 5, 0), mode, onRoof }) as unknown as Player;

const below = (bystander: boolean): Victim => ({ position: new Vector3(3.4, 0, 0), alive: true, bystander, kill: () => undefined });

describe('victimBelow', () => {
  it('offers a passer-by only to a man stood at the edge over him', () => {
    const walker = below(true);
    expect(victimBelow(arman(-0.4), [walker], world)).toBe(walker);
    expect(victimBelow(arman(-1.05), [walker], world)).toBeNull();
    expect(victimBelow(arman(-0.4, 'air', false), [walker], world)).toBeNull();
  });

  it('offers a guard or the mark as before, from the roof or in mid-leap', () => {
    const guard = below(false);
    expect(victimBelow(arman(-1.05), [guard], world)).toBe(guard);
    expect(victimBelow(arman(-0.4, 'air', false), [guard], world)).toBe(guard);
  });
});
