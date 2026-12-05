import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { addLayoutColliders } from './colliders';
import { FORT_BOUNDS, FORT_PATROLS, GATE, INNER_GATE, RAMPART, WALLS } from './fortLayout';
import { NORTH_STAIR } from './fortStair';
import { ledgeFaceOf } from './ledges';

function world(): CollisionWorld {
  const w = new CollisionWorld();
  addLayoutColliders(w);
  return w;
}

describe('the fort shell', () => {
  it('leaves the gate passage open at head height', () => {
    const passage = new Box3(new Vector3(FORT_BOUNDS.east - 4.5, 0, -GATE.half + 0.4), new Vector3(FORT_BOUNDS.east + 0.5, 2, GATE.half - 0.4));
    const blocking = world().colliders.filter((c) => c.box.intersectsBox(passage) && c.box.max.y > 0.45);
    expect(blocking.map((c) => c.tag)).toEqual([]);
  });

  it('leaves the palace gate open at head height', () => {
    const passage = new Box3(new Vector3(-128.5, 0, -INNER_GATE.half + 0.4), new Vector3(-123.5, 2, INNER_GATE.half - 0.4));
    const blocking = world().colliders.filter((c) => c.box.intersectsBox(passage) && c.box.max.y > 0.45);
    expect(blocking.map((c) => c.tag)).toEqual([]);
  });

  it('walks the whole rampart without a break, over bastions and the gatehouses', () => {
    const w = world();
    const { east, west, north, south } = FORT_BOUNDS;
    const ring: Array<[number, number]> = [];
    for (let z = south + 2; z <= north - 2; z += 0.5) ring.push([east - 2, z], [west + 2, z]);
    for (let x = west + 2; x <= east - 2; x += 0.5) ring.push([x, north - 2], [x, south + 2]);
    for (let z = south + 2; z <= north - 2; z += 0.5) ring.push([-126, z]); // the wall between ward and palace
    const gaps = ring.filter(([x, z]) => w.groundAt(x, z, RAMPART, 0.3) < RAMPART);
    expect(gaps).toEqual([]);
  });

  it('climbs the dog-leg stair one step at a time, round the landing, up to the walk', () => {
    const w = world();
    const { a, b, landing } = NORTH_STAIR;
    const path: Array<[number, number]> = [];
    for (let x = NORTH_STAIR.startX + 0.5; x > landing.x1 - 0.2; x -= 0.25) path.push([x, (a.z0 + a.z1) / 2]);
    for (let z = (a.z0 + a.z1) / 2; z < (b.z0 + b.z1) / 2; z += 0.25) path.push([landing.x0 + 0.2, z]);
    for (let x = landing.x0 + 0.2; x < landing.x0 + 0.5 * 17 - 0.1; x += 0.25) path.push([x, (b.z0 + b.z1) / 2]);
    let y = 0;
    for (const [x, z] of path) {
      const next = w.groundAt(x, z, y, 0.1);
      expect(next - y, `step at ${x.toFixed(2)},${z.toFixed(2)}`).toBeLessThanOrEqual(0.45 + 1e-6);
      expect(next, `at ${x.toFixed(2)},${z.toFixed(2)}`).toBeGreaterThanOrEqual(y - 1e-6);
      y = next;
    }
    expect(y).toBeCloseTo(RAMPART);
  });

  it('leaves an undercroft you can walk into under the stair', () => {
    const w = world();
    const blocked = w.colliders.filter((c) => c.box.min.x < -93 && c.box.max.x > -94 && c.box.min.z < 22.5 && c.box.max.z > 21.5 && c.box.max.y > 0.45 && c.box.min.y < 1.75);
    expect(blocked.map((c) => c.tag)).toEqual([]);
  });

  it('can be climbed from outside on every curtain wall, up to the walk', () => {
    for (const w of WALLS) {
      for (const n of w.climbable) {
        const face = ledgeFaceOf(w.id, n);
        expect(face, `${w.id} ${n.x},${n.z}`).not.toBeNull();
        expect(face!.top).toBe(RAMPART);
      }
    }
  });

  it('starts each patrol standing on the surface it walks', () => {
    const w = world();
    for (const { points, level } of FORT_PATROLS) {
      for (const [x, z] of points) expect(w.groundAt(x, z, level + 0.1)).toBeCloseTo(level);
    }
  });
});
