import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { distanceXZ } from './geometry';
import { FiringSpot } from './firingSpot';
import { NavGrid, type NavPoint } from './navGrid';
import { type Ground, vantage } from './standoff';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 =>
  new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));

function ground(...boxes: Box3[]): Ground {
  const collision = new CollisionWorld();
  for (const b of boxes) collision.add(b);
  return { collision, grid: new NavGrid(collision) };
}

/** Frames until a spot comes back, or null. */
function search(firing: FiringSpot, g: Ground, post: NavPoint, quarry: NavPoint): NavPoint | null {
  for (let frame = 0; frame < 120; frame++) {
    const spot = firing.update(1 / 60, g, post, quarry);
    if (spot) return spot;
  }
  return null;
}

describe('FiringSpot', () => {
  // A 14 m tower top: from its middle the deck hides the road below.
  const tower = () => ground(box(-6, 0, -6, 6, 14, 6));
  const post = { x: 0, y: 14, z: 0 };
  const east = { x: 20, y: 0, z: 0 };
  const west = { x: -20, y: 0, z: 0 };

  it('walks to the edge facing the quarry, and stays on the tower', () => {
    const spot = search(new FiringSpot(new Map()), tower(), post, east);
    expect(spot?.y).toBe(14);
    expect(spot?.x).toBeGreaterThan(4);
    expect(spot?.x).toBeLessThan(6.2);
  });

  it('keeps the spot for a second of losing sight, then finds another', () => {
    const g = tower();
    const firing = new FiringSpot(new Map());
    const first = search(firing, g, post, east);
    for (let i = 0; i < 30; i++) expect(firing.update(1 / 60, g, post, west)).toBe(first);
    for (let i = 0; i < 120; i++) firing.update(1 / 60, g, post, west);
    expect(firing.update(1 / 60, g, post, west)?.x).toBeLessThan(-4);
  });

  it('never gives two archers the same place', () => {
    const g = tower();
    const claims = new Map<FiringSpot, NavPoint>();
    const a = search(new FiringSpot(claims), g, post, east);
    const b = search(new FiringSpot(claims), g, post, east);
    expect(a && b && distanceXZ(a, b)).toBeGreaterThanOrEqual(1.6);
  });
});

describe('vantage', () => {
  // A house 7 m high across an 8 m street from another: no street spot sees a man set back on the roof.
  const street = () => ground(box(-30, 0, -30, -4, 7, 30), box(4, 0, -30, 30, 7, 30));

  it('stands back out from the wall even when nowhere below can see him', () => {
    const spot = vantage(street(), { x: -3.6, y: 0, z: 0 }, { x: -6, y: 7, z: 0 }, []);
    expect(spot?.sighted).toBe(false);
    expect(spot?.x).toBeGreaterThanOrEqual(1);
  });

  it('takes a spot that sees him when there is one', () => {
    const spot = vantage(ground(box(-14, 0, -6, -4, 7, 6)), { x: -3.6, y: 0, z: 0 }, { x: -4.5, y: 7, z: 0 }, []);
    expect(spot?.sighted).toBe(true);
    expect(spot?.x).toBeGreaterThan(0);
  });
});
