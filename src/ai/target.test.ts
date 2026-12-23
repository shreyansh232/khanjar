import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player } from '../core/types';
import { distanceXZ } from './geometry';
import { Target } from './target';

const character = () => ({ root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined, onFootfall: () => undefined, update: () => undefined });
const ctx = {
  collision: new CollisionWorld(), camera: new PerspectiveCamera(), scene: { add: () => undefined },
  characters: { create: character },
} as unknown as GameContext;

describe('Target', () => {
  it('walks round a man standing on his road, never through him', () => {
    const target = new Target(ctx, [[0, 0], [0, 10]], [[0, 10]], new Set());
    const player = { position: new Vector3(0, 0, 4) } as unknown as Player;
    let closest = Infinity;
    let furthest = 0;
    for (let t = 0; t < 20; t += 1 / 60) {
      target.update(1 / 60, [], player);
      closest = Math.min(closest, distanceXZ(target.position, player.position));
      furthest = Math.max(furthest, target.position.z);
    }
    expect(closest).toBeGreaterThan(0.6);
    expect(furthest).toBeGreaterThan(9);
  });
});
