import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Guard } from '../ai/guards';
import { CollisionWorld } from '../core/collision';
import type { Player } from '../core/types';
import { INNER_WALL } from '../world/fortLayout';
import { InnerGate } from './innerGate';

const gate = () => {
  const position = new Vector3(INNER_WALL.x1 + 1, 0, 0);
  const front = { position, idle: true, canSee: () => true, address: () => undefined } as unknown as Guard;
  const player = { position: position.clone().setX(position.x + 2), mode: 'ground', gait: 'walk', glance: () => undefined } as unknown as Player;
  return new InnerGate({ player, collision: new CollisionWorld(), guards: [front, front] });
};

describe('E at the inner gate', () => {
  it('is left to the blade until he is asked, and taken from it while he is', () => {
    const inner = gate();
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
