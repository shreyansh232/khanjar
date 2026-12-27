import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Guard } from '../ai/guards';
import { CollisionWorld } from '../core/collision';
import type { Player } from '../core/types';
import { INNER_WALL } from '../world/fortLayout';
import { InnerGate, WELCOME } from './innerGate';
import { LET_BY } from './wordRules';

const gate = () => {
  const position = new Vector3(INNER_WALL.x1 + 1, 0, 0);
  const front = { position, idle: true, canSee: () => true, address: () => undefined } as unknown as Guard;
  const player = { position: position.clone().setX(position.x + 2), mode: 'ground', gait: 'walk', glance: () => undefined, reframe: () => undefined } as unknown as Player;
  return { player, inner: new InnerGate({ player, collision: new CollisionWorld(), guards: [front, front] }) };
};
const frames = (inner: InnerGate, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) inner.update(1 / 30, true, false); };

describe('E at the inner gate', () => {
  it('is left to the blade until he is asked, and taken from it while he is', () => {
    const { inner } = gate();
    const input = { consume: vi.fn() };
    inner.keepBlade(input);
    expect(input.consume).not.toHaveBeenCalled();
    inner.update(1 / 60, true, false);
    inner.keepBlade(input);
    inner.interaction.perform();
    inner.update(1 / 60, true, false);
    expect(inner.talking).toBe(true);
    inner.keepBlade(input);
    expect(input.consume.mock.calls).toEqual([['KeyE'], ['KeyE']]);
  });
});

describe('a man let by at the inner gate', () => {
  const other = {} as Guard;
  const letBy = () => {
    const made = gate();
    frames(made.inner, 0.1);
    made.inner.interaction.perform();
    frames(made.inner, LET_BY + 0.2);
    return made;
  };

  it('is told to go in, once', () => {
    const { inner, player } = letBy();
    expect(inner.objective).toBe('He stands aside. Go in.');
    player.position.x = INNER_WALL.x0 - 1;
    frames(inner, 0.1);
    player.position.x = INNER_WALL.x1 + 3;
    frames(inner, 0.1);
    expect(inner.objective).toBeNull();
  });

  it('is nothing to look at for his first steps in the palace, and only there, and only if he walks', () => {
    const { inner, player } = letBy();
    expect(inner.passes(other)).toBe(false);
    player.position.x = INNER_WALL.x0 - 5;
    frames(inner, 5);
    expect(inner.passes(other)).toBe(true);
    Object.assign(player, { gait: 'run' });
    frames(inner, 0.1);
    expect(inner.passes(other)).toBe(false);
    Object.assign(player, { gait: 'walk' });
    frames(inner, WELCOME);
    expect(inner.passes(other)).toBe(false);
  });

  it('is asked though he comes to it down a step', () => {
    const { inner, player } = gate();
    Object.assign(player, { mode: 'air' });
    frames(inner, 0.2);
    expect(inner.asking).toBe(true);
  });
});
