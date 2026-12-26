import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { PlayerBody } from './body';
import { edgeToTake, TOP } from './topEdge';

const NORTH = { x: 0, z: 1 };

function worldWith(...boxes: Array<[lo: [number, number, number], hi: [number, number, number], climbable?: boolean]>): CollisionWorld {
  const world = new CollisionWorld();
  for (const [lo, hi, climbable = false] of boxes) world.add(new Box3(new Vector3(...lo), new Vector3(...hi)), climbable, 'thing');
  return world;
}

/** What a man at `z` (feet at `y`) going along `dir` takes hold of. */
function taken(world: CollisionWorld, dir = NORTH, at: Partial<{ x: number; y: number; z: number; fall: number; speed: number; air: boolean; jumping: boolean }> = {}) {
  const { x = 0, y = 0, z = -0.7, fall = 0, speed = 4.7, air = false, jumping = false } = at;
  const body = new PlayerBody(new Vector3(x, y, z), world);
  body.velocity.set(dir.x * speed, -fall, dir.z * speed);
  body.mode = air ? 'air' : 'ground';
  return edgeToTake(world.colliders, body, dir, jumping);
}

describe('edgeToTake', () => {
  it.each([[0.4, false], [0.5, true], [1.4, true], [1.9, true], [2.1, false]])('a roof %s m up: %s', (rise, takes) => {
    expect(taken(worldWith([[-3, -1, 0], [3, rise, 6], true])) !== null).toBe(takes);
  });

  it('goods without handholds are taken higher than a wall that has them', () => {
    expect(taken(worldWith([[-1, 0, 0], [1, 2.3, 1.1]]))).not.toBeNull();
    expect(taken(worldWith([[-1, 0, 0], [1, 2.3, 1.1], true]))).toBeNull();
  });

  describe('an awning over a stall', () => {
    const stall = worldWith([[-1.2, 0, 0], [1.2, 2.3, 1]], [[-1.35, 2.06, -0.6], [1.35, 2.2, 1]]);

    it('is taken by its lip, not from beneath', () => {
      const edge = taken(stall, NORTH, { z: -1.3 })!;
      expect(edge.grip.y).toBeCloseTo(2.2);
      expect(edge.grip.z).toBeCloseTo(-0.55);
    });

    it('does not catch him on his way along the street under it', () => {
      const along = { x: 1, z: 0 };
      for (let x = -3; x < 3; x += 0.05) expect(taken(stall, along, { x, z: -0.35 })).toBeNull();
    });
  });

  it('a post is nothing to stand on: he runs past it', () => {
    const lamp = worldWith([[-0.15, 0, 0], [0.15, 2.3, 0.3]]);
    expect(taken(lamp)).toBeNull();
    expect(taken(lamp, NORTH, { jumping: true })).toBeNull();
    expect(taken(lamp, NORTH, { air: true, y: 1.2 })).toBeNull();
    // A wall as thin, but long, is.
    expect(taken(worldWith([[-2, 0, 0], [2, 1.7, 0.3]]))).not.toBeNull();
  });

  it('puts the hands on the parapet of a roof, and on the edge of goods', () => {
    const roof = taken(worldWith([[-3, 0, 0], [3, 1.4, 6], true]))!;
    expect(roof.grip.y).toBeCloseTo(1.4 + TOP.parapet.rise);
    expect(roof.grip.z).toBeCloseTo(TOP.parapet.inside);
    const goods = taken(worldWith([[-3, 0, 0], [3, 1.4, 6]]))!;
    expect(goods.grip.y).toBeCloseTo(1.4);
    expect(goods.landing).toMatchObject({ y: 1.4, z: TOP.stand });
  });

  it('keeps both hands on it when he comes at the corner', () => {
    const edge = taken(worldWith([[-0.05, 0, 0], [3, 1.4, 3]]))!;
    expect(edge.grip.x - edge.hands).toBeGreaterThanOrEqual(-0.05);
  });

  it('lets him run past what stands beside his way', () => {
    const wall = worldWith([[0.35, 0, -5], [2, 1.4, 5]]);
    expect(taken(wall, { x: 0.3, z: Math.sqrt(1 - 0.09) })).toBeNull();
    // One shoulder meets the corner of it.
    expect(taken(worldWith([[0.14, 0, 0], [2, 1.4, 5]]))).toBeNull();
  });

  it('takes what one shoulder has run into, once it holds him', () => {
    const world = worldWith([[0.14, 0, 0], [2, 1.4, 5]]);
    const body = new PlayerBody(new Vector3(0, 0, -0.31), world);
    for (let i = 0; i < 5; i++) body.step(1 / 60, { x: 0, z: 4.7 }, 40);
    expect(edgeToTake(world.colliders, body, NORTH)).not.toBeNull();
  });

  it('with Space he jumps for a higher wall', () => {
    const world = worldWith([[-3, 0, 0], [3, 2.4, 6], true]);
    expect(taken(world)).toBeNull();
    expect(taken(world, NORTH, { jumping: true })).not.toBeNull();
  });

  it('takes the top of a stair from its flank, and leaves its front to his feet', () => {
    const flight = Array.from({ length: 6 }, (_, i): [[number, number, number], [number, number, number]] => [[i * 0.45, 0, 0], [6, 0.3 * (i + 1), 4]]);
    expect(taken(worldWith(...flight), NORTH, { x: 5 })!.landing.y).toBeCloseTo(1.8);
    expect(taken(worldWith(...flight), { x: 1, z: 0 }, { x: -0.7, z: 2 })).toBeNull();
  });

  it('stands closer to the edge on a narrow ledge', () => {
    expect(taken(worldWith([[-2, 0, 0], [2, 1, 3]], [[-2, 0, 0.6], [2, 3, 3]]))!.landing.z).toBeCloseTo(TOP.standNarrow);
  });

  it('puts no hand on an ox or a fire', () => {
    for (const tag of ['beast', 'fort-brazier']) {
      const world = new CollisionWorld();
      world.add(new Box3(new Vector3(-1, 0, 0), new Vector3(1, 1.4, 2)), false, tag);
      expect(taken(world)).toBeNull();
    }
  });

  it('needs room to stand on top', () => {
    const goods: [[number, number, number], [number, number, number]] = [[-1, 0, 0], [1, 1.4, 1.5]];
    expect(taken(worldWith(goods, [[-3, 0, 0.45], [3, 6, 5]]))).toBeNull();
    expect(taken(worldWith(goods, [[-3, 2.6, -2], [3, 2.8, 5]]))).toBeNull();
  });

  describe('in the air', () => {
    const roof = worldWith([[-3, 0, 0], [3, 7.4, 8], true]);

    it('catches an edge his feet will not clear', () => {
      expect(taken(roof, NORTH, { y: 6.2, z: -0.6, fall: 2, air: true })).not.toBeNull();
    });

    it('leaves one alone that he flies over', () => {
      expect(taken(roof, NORTH, { y: 7.45, z: -0.6, fall: -1, air: true })).toBeNull();
    });

    it('does not stop a long fall with his hands', () => {
      expect(taken(roof, NORTH, { y: 6.2, z: -0.6, fall: TOP.fall + 1, air: true })).toBeNull();
    });

    it('cannot reach one too far over his head', () => {
      expect(taken(roof, NORTH, { y: 5.6, z: -0.6, fall: 2, air: true })).toBeNull();
    });
  });
});
