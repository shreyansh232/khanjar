import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { PlayerBody } from './body';

const DT = 1 / 60;

function bodyBesideWall(): PlayerBody {
  const world = new CollisionWorld();
  world.add(new Box3(new Vector3(2, 0, -20), new Vector3(4, 6, 20)), true, 'house');
  return new PlayerBody(new Vector3(0, 0, 0), world);
}

describe('PlayerBody against a wall', () => {
  it('loses the speed the wall blocks: running into it he stands still', () => {
    const body = bodyBesideWall();
    for (let i = 0; i < 90; i++) body.step(DT, { x: 4.8, z: 0 }, 16);
    expect(body.position.x).toBeCloseTo(1.7, 1);
    expect(body.groundSpeed).toBeLessThan(0.05);
    expect(body.lastWall?.tag).toBe('house');
  });

  it('slides along it at the speed it leaves him', () => {
    const body = bodyBesideWall();
    for (let i = 0; i < 90; i++) body.step(DT, { x: 3, z: 3 }, 16);
    expect(body.velocity.x).toBeCloseTo(0, 2);
    expect(body.velocity.z).toBeCloseTo(3, 1);
  });
});
