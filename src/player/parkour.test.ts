import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { arcPoint, crenelGap, edgeAhead, vaultLanding, wallAhead } from './parkour';

const R = 0.3;
const east = { x: 1, z: 0 };

function world(): CollisionWorld {
  const w = new CollisionWorld();
  w.add(new Box3(new Vector3(2, 0, -5), new Vector3(8, 7, 5)), true, 'building');
  w.add(new Box3(new Vector3(-3, 0, -1), new Vector3(-2, 0.9, 1)), false, 'cart');
  w.add(new Box3(new Vector3(-6, 0, -1), new Vector3(-5, 2.3, 1)), false, 'stall');
  return w;
}

describe('wallAhead', () => {
  it('finds a building face just ahead', () => {
    expect(wallAhead(world().colliders, { x: 1.4, y: 0, z: 0 }, east, R)?.tag).toBe('building');
  });

  it('ignores walls that are far away or behind', () => {
    expect(wallAhead(world().colliders, { x: -1, y: 0, z: 0 }, east, R)).toBeNull();
  });
});

describe('vaultLanding', () => {
  const west = { x: -1, z: 0 };

  it('vaults a cart and lands beyond it', () => {
    const landing = vaultLanding(world().colliders, { x: -1.5, y: 0, z: 0 }, west, R);
    expect(landing).not.toBeNull();
    expect(landing!.x).toBeLessThan(-3);
  });

  it('starts on a high thing from further out than on a low one', () => {
    const found = (height: number) => {
      const w = new CollisionWorld();
      w.add(new Box3(new Vector3(-1, 0, 1.4), new Vector3(1, height, 2)), false, 'goods');
      return vaultLanding(w.colliders, { x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, R) !== null;
    };
    expect([found(0.6), found(1.1)]).toEqual([false, true]);
  });

  it('does not vault a tall stall', () => {
    expect(vaultLanding(world().colliders, { x: -4.5, y: 0, z: 0 }, west, R)).toBeNull();
  });
});

describe('something he only brushes with a shoulder', () => {
  it.each([0.6, 1.2])('takes him on past it, never back (%s m high)', (height) => {
    const w = new CollisionWorld();
    w.add(new Box3(new Vector3(0.14, 0, 1), new Vector3(0.86, height, 2.4)), false, 'goods');
    for (const lean of [-0.1, -0.05, 0, 0.05]) {
      const dir = { x: lean, z: Math.sqrt(1 - lean * lean) };
      const landing = vaultLanding(w.colliders, { x: 0, y: 0, z: 0.5 }, dir, R);
      expect(landing!.x * dir.x + (landing!.z - 0.5) * dir.z).toBeGreaterThan(0.8);
    }
  });
});

describe('edgeAhead', () => {
  it('sees the drop at the edge of a roof', () => {
    const w = world();
    const groundAt = (x: number, z: number, y: number) => w.groundAt(x, z, y);
    expect(edgeAhead(groundAt, { x: 7.8, y: 7, z: 0 }, east, R)).toBe(true);
    expect(edgeAhead(groundAt, { x: 5, y: 7, z: 0 }, east, R)).toBe(false);
  });
});

describe('arcPoint', () => {
  it('starts and ends at the endpoints', () => {
    const from = { x: 0, y: 7, z: 0 };
    const to = { x: 3, y: 0, z: 0 };
    expect(arcPoint(from, to, 0, 0.5)).toEqual(from);
    const end = arcPoint(from, to, 1, 0.5);
    expect(end.x).toBeCloseTo(3);
    expect(end.y).toBeCloseTo(0);
  });
});

describe('crenelGap', () => {
  const fort = { buildingId: 'fw-s1', width: 20 };

  it('moves a fort wall-walk climber to the nearest gap between the merlons (every 0.9 m from the wall end)', () => {
    for (const u of [-3, -2.5, 0, 0.44, 4.1]) {
      const gap = crenelGap(fort, u);
      expect(Math.abs(gap - u)).toBeLessThanOrEqual(0.45 + 1e-9);
      expect(((gap + fort.width / 2) / 0.9) % 1).toBeCloseTo(0, 6);
    }
  });

  it('leaves house parapets alone', () => {
    expect(crenelGap({ buildingId: 'b11', width: 10 }, 1.234)).toBe(1.234);
  });
});
