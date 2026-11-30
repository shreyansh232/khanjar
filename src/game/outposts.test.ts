import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { addLayoutColliders } from '../world/colliders';
import { ARCHER_POSTS, KNIFE_CACHES } from './outposts';

function world(): CollisionWorld {
  const w = new CollisionWorld();
  addLayoutColliders(w);
  return w;
}

describe('fort outposts', () => {
  it('man two or three archer posts, each with a floor at its level (a deck may sit a step above)', () => {
    const w = world();
    expect(ARCHER_POSTS.length).toBeGreaterThanOrEqual(2);
    expect(ARCHER_POSTS.length).toBeLessThanOrEqual(3);
    for (const post of ARCHER_POSTS) {
      const floor = w.groundAt(post.x, post.z, post.level + 0.6, 0.3);
      expect(floor, `post at ${post.x}, ${post.z}`).toBeGreaterThanOrEqual(post.level - 0.05);
      expect(floor).toBeLessThanOrEqual(post.level + 0.6);
    }
  });

  it('lay the knife caches on the ground at the height the plan gives', () => {
    const w = world();
    expect(KNIFE_CACHES.length).toBeGreaterThanOrEqual(2);
    for (const [x, y, z] of KNIFE_CACHES) {
      expect(w.groundAt(x, z, y + 0.3, 0.2), `cache at ${x}, ${z}`).toBeCloseTo(y, 0);
    }
  });
});
