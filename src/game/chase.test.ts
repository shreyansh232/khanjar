// E hammered during the chase is for the runner and for armed men: never a blow for Kesho, nor a drop on a passer-by.
import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Victim } from '../combat/arena';
import { victimBelow } from '../combat/reach';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player, PlayerMode } from '../core/types';
import { Chase } from './chase';
import type { CourtRunner } from './courtRunner';
import { CRY } from './runnerLines';

const man = (bystander: boolean, x = 0): Victim => ({ position: new Vector3(x, 0, 1.6), alive: true, bystander, kill: () => undefined });

/** Arman at the edge of a roof, three metres over the street, and the chase with its runner far off. */
function atTheEdge() {
  const collision = new CollisionWorld();
  collision.add(new Box3(new Vector3(-9, -1, -9), new Vector3(9, 0, 9)));
  collision.add(new Box3(new Vector3(-3, 0, -3), new Vector3(3, 3, 0.5)));
  const player = { position: new Vector3(0, 3, 0.3), yaw: 0, mode: 'ground' as PlayerMode, onRoof: true, glance: () => undefined };
  const runner = { ...man(true, 20), update: () => undefined };
  const figure = { body: runner, takeUp: () => undefined } as unknown as CourtRunner;
  const armed: Victim[] = [];
  const chase = new Chase({ collision } as GameContext, player as unknown as Player, figure, () => undefined, armed);
  const below = (who: Victim) => victimBelow(player as unknown as Player, [who].filter((v) => !chase.spares(v)), collision);
  return { chase, player, runner, below, armed };
}

describe('E during the chase', () => {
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

  it('spares them on the ground as well, Kesho in his yard among them, and lets the street be when it is over', () => {
    const { chase, player } = atTheEdge();
    const kesho = man(true);
    Object.assign(player, { onRoof: false });
    expect(chase.spares(kesho)).toBe(false);
    chase.begin(true);
    chase.update(0.02, false);
    expect(chase.spares(kesho)).toBe(true);
    chase.reset();
    expect(chase.spares(kesho)).toBe(false);
  });
});

describe('the runner’s cry', () => {
  it('stays up long enough to be read, and comes down even if he is cut down under it', () => {
    const { chase, runner } = atTheEdge();
    Object.assign(runner, { animate: () => undefined, turnTo: () => undefined });
    const wait = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.05) chase.update(0.05, true);
    };
    chase.begin(true);
    wait(1);
    Object.assign(runner, { alive: false });
    wait(1);
    expect(chase.saying).toEqual(CRY);
    wait(1);
    expect(chase.saying).toBeNull();
  });
});

describe('the letter in his hand', () => {
  /** The runner dead at his feet and the letter just taken off him. */
  function reading() {
    const made = atTheEdge();
    made.chase.search.perform();
    return made;
  }

  it('is up for E to put away', () => {
    const { chase } = reading();
    expect(chase.note).not.toBeNull();
    expect(chase.reading).toBe(true);
    chase.putAway();
    expect(chase.note).toBeNull();
    expect(chase.reading).toBe(false);
  });

  it('leaves E to the blade with an armed man at arm’s length, and only on his own floor', () => {
    const { chase, player, armed } = reading();
    const guard = man(false);
    guard.position.set(0, player.position.y, 1.6);
    armed.push(guard);
    expect(chase.reading).toBe(false);
    guard.position.y = 0;
    expect(chase.reading).toBe(true);
    guard.position.set(8, player.position.y, 0);
    expect(chase.reading).toBe(true);
  });
});
