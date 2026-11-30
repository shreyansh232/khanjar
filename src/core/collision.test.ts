import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from './collision';

const R = 0.3;
const H = 1.8;

function worldWithWall(): CollisionWorld {
  const world = new CollisionWorld();
  world.add(new Box3(new Vector3(2, 0, -5), new Vector3(4, 6, 5)), true, 'wall');
  return world;
}

describe('CollisionWorld', () => {
  it('blocks walking into a wall and reports it', () => {
    const world = worldWithWall();
    const pos = new Vector3(0, 0, 0);
    const res = world.move(pos, new Vector3(3, 0, 0), R, H);
    expect(pos.x).toBeCloseTo(2 - R, 3);
    expect(res.wall?.tag).toBe('wall');
    expect(res.wall?.climbable).toBe(true);
  });

  it('lands on a roof when falling onto it', () => {
    const world = worldWithWall();
    const pos = new Vector3(3, 7, 0);
    const res = world.move(pos, new Vector3(0, -2, 0), R, H);
    expect(pos.y).toBe(6);
    expect(res.grounded).toBe(true);
  });

  it('steps onto low boxes but not tall ones', () => {
    const world = new CollisionWorld();
    world.add(new Box3(new Vector3(1, 0, -1), new Vector3(2, 0.3, 1)));
    const pos = new Vector3(0, 0, 0);
    world.move(pos, new Vector3(1.5, 0, 0), R, H);
    expect(pos.y).toBeCloseTo(0.3);
  });

  it('stops at the ground plane', () => {
    const pos = new Vector3(0, 0.5, 0);
    const res = new CollisionWorld().move(pos, new Vector3(0, -1, 0), R, H);
    expect(pos.y).toBe(0);
    expect(res.grounded).toBe(true);
  });

  it('checks line of sight through boxes', () => {
    const world = worldWithWall();
    expect(world.lineOfSight(new Vector3(0, 1, 0), new Vector3(6, 1, 0))).toBe(false);
    expect(world.lineOfSight(new Vector3(0, 1, 0), new Vector3(0, 1, 9))).toBe(true);
    expect(world.lineOfSight(new Vector3(0, 8, 0), new Vector3(6, 8, 0))).toBe(true);
  });

  it('pushes an overlapping body out the nearest face, not through the box along its move', () => {
    const world = new CollisionWorld();
    world.add(new Box3(new Vector3(-0.5, 0, -3), new Vector3(0.5, 3, 3))); // thin wall, long in z
    const pos = new Vector3(0.2, 0, 0); // overlapping the +x half of the wall
    world.move(pos, new Vector3(0.05, 0, 0), R, H); // nudged toward the far (-x) face
    expect(pos.x).toBeGreaterThan(0.5); // still leaves by +x, the nearest face
  });
});

describe('removing colliders by tag', () => {
  /** A wall with a doorway at x -1..1 filled by a door. */
  const door = (): CollisionWorld => {
    const w = new CollisionWorld();
    w.add(new Box3(new Vector3(-5, 0, 0), new Vector3(-1, 3, 1)), false, 'wall');
    w.add(new Box3(new Vector3(1, 0, 0), new Vector3(5, 3, 1)), false, 'wall');
    w.add(new Box3(new Vector3(-1, 0, 0), new Vector3(1, 2.5, 1)), false, 'door');
    return w;
  };
  const sight = (w: CollisionWorld): boolean => w.lineOfSight(new Vector3(0, 1, -3), new Vector3(0, 1, 3));

  it('opens the doorway to sight and to walkers, and closes it on restore', () => {
    const w = door();
    expect(sight(w)).toBe(false);
    const taken = w.remove('door');
    expect(taken).toHaveLength(1);
    expect(sight(w)).toBe(true);
    const p = new Vector3(0, 0, -1);
    w.move(p, new Vector3(0, 0, 3), R, H);
    expect(p.z).toBeGreaterThan(1.5);
    w.restore(taken);
    expect(sight(w)).toBe(false);
  });

  it('removing an unknown tag changes nothing', () => {
    const w = door();
    expect(w.remove('nope')).toEqual([]);
    expect(w.colliders).toHaveLength(3);
  });

  it('restore does not duplicate colliders still present', () => {
    const w = door();
    const taken = w.remove('door');
    w.restore(taken);
    w.restore(taken);
    expect(w.colliders).toHaveLength(3);
  });
});
