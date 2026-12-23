import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { PlayerBody, RADIUS } from './body';
import { WallHand } from './wallHand';

const DT = 1 / 60;

/** He walks into a wall `height` m tall whose face is at z = 2, for a second. */
function against(height: number): { hand: WallHand; body: PlayerBody } {
  const world = new CollisionWorld();
  world.add(new Box3(new Vector3(-5, 0, 2), new Vector3(5, height, 3)), false);
  const body = new PlayerBody(new Vector3(0, 0, 2 - RADIUS - 0.1), world);
  const hand = new WallHand(world);
  for (let t = 0; t < 1; t += DT) {
    body.step(DT, { x: 0, z: 1.5 }, 20);
    hand.update(DT, body, true);
  }
  return { hand, body };
}

describe('WallHand', () => {
  it('lays his left hand on the wall he pushes against, and takes it down when he stops', () => {
    const { hand, body } = against(4);
    const { handL, ease } = hand.update(DT, body, true)!;
    expect(ease).toBe(1);
    expect(handL!.x).toBeGreaterThan(0.1);
    expect(2 - handL!.z).toBeGreaterThan(0.03);
    expect(2 - handL!.z).toBeLessThan(0.1);
    for (let t = 0; t < 0.5; t += DT) {
      body.step(DT, { x: 0, z: 0 }, 20);
      hand.update(DT, body, true);
    }
    expect(hand.update(DT, body, true)).toBeNull();
  });

  it('finds nothing to lean on over a low wall, and leaves his hands alone when they are needed', () => {
    const low = against(0.9);
    expect(low.hand.update(DT, low.body, true)).toBeNull();
    const world = new CollisionWorld();
    expect(new WallHand(world).update(DT, low.body, false)).toBeNull();
  });
});
