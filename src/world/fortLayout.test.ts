import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { addLayoutColliders } from './colliders';
import { FORT_BOUNDS, FORT_PATROLS, GATE, INNER_GATE, RAMPART, STAIR, WALLS, stairSteps } from './fortLayout';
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

  it('climbs the stairs one step at a time up to the walk', () => {
    const steps = stairSteps();
    steps.forEach((s, i) => {
      const rise = s[4] - (i === 0 ? 0 : steps[i - 1][4]);
      expect([0, STAIR.rise].some((r) => Math.abs(rise - r) < 1e-6)).toBe(true); // a step, or a landing
    });
    expect(steps.at(-1)![4]).toBe(RAMPART);
    const top = steps.at(-1)!;
    expect(world().groundAt((top[0] + top[3]) / 2, top[5] + 0.5, RAMPART)).toBe(RAMPART);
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
