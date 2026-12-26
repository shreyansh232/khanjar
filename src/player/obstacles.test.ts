import { Box3, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { PlayerBody } from './body';
import { Obstacles } from './obstacles';
import type { WallClimbing } from './wallClimbing';

/** A runner at the origin going north at a crate, his left foot under him with its ball `ball` m up. */
function takeOff(ball: number) {
  const world = new CollisionWorld();
  world.add(new Box3(new Vector3(-0.6, 0, 0.7), new Vector3(0.6, 0.6, 1.4)), false, 'goods');
  const body = { position: new Vector3(), groundSpeed: 4.8 } as PlayerBody;
  const root = new Object3D();
  const ankle = new Object3D();
  const toes = new Object3D();
  ankle.name = 'foot_l';
  toes.name = 'ball_l';
  ankle.position.set(-0.1, 0.08, -0.05);
  toes.position.set(-0.1, ball, 0.07);
  root.add(ankle, toes);
  const obstacles = new Obstacles(world, body, {} as WallClimbing);
  const legs = { root, stridePhase: 0, stepFrom: () => {} };
  const step = obstacles.over({ x: 0, z: 1 }, legs)!.update(1 / 60);
  return { step, ankle: ankle.position };
}

describe('Obstacles.over', () => {
  it('pushes off the foot he stands on, where it stands', () => {
    const { step, ankle } = takeOff(0.02);
    expect(step.limbs!.share!.footL).toBe(1);
    expect(step.limbs!.footL).toEqual(ankle);
  });

  it('leaves a foot that is still in the air to come down where the leap has it', () => {
    const { step, ankle } = takeOff(0.2);
    expect(step.limbs!.share!.footL).toBeLessThan(1);
    expect(step.limbs!.footL!.distanceTo(ankle)).toBeGreaterThan(0.1);
  });
});
