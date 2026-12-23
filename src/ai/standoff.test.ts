import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { NavGrid } from './navGrid';
import { Posse, Standoff } from './standoff';

/** A hunter on the road east of a house 6 m high. */
function outsideAHouse() {
  const collision = new CollisionWorld();
  collision.add(new Box3(new Vector3(-4, 0, -4), new Vector3(4, 6, 4)));
  return { ground: { collision, grid: new NavGrid(collision) }, standoff: new Standoff(new Posse()), hunter: { x: 12, y: 0, z: 0 } };
}

describe('Standoff', () => {
  it('is given up once the quarry comes down, even right beside where he was', () => {
    const { ground, standoff, hunter } = outsideAHouse();
    const roof = { x: 3.5, y: 6, z: 0 };
    standoff.begin(ground, roof, hunter);
    expect(standoff.holds(roof, hunter)).toBe(true);
    expect(standoff.holds({ x: 4.6, y: 0, z: 0 }, hunter)).toBe(false);
  });

  it('holds while a quarry shut away on the same level stays put', () => {
    const { ground, standoff, hunter } = outsideAHouse();
    const behind = { x: -8, y: 0, z: 0 };
    standoff.begin(ground, behind, hunter);
    expect(standoff.holds({ x: -7, y: 0, z: 0 }, hunter)).toBe(true);
    expect(standoff.holds({ x: 8, y: 0, z: 0 }, hunter)).toBe(false);
  });
});
