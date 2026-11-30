import { describe, expect, it } from 'vitest';
import { aimVelocity, leadAim, segmentHitsCylinder, spread, stepFlight, type V3 } from './ballistics';

const G = 9.8;
const SPEED = 35;

/** Flies a shot until it passes `target`'s horizontal distance; returns the position there. */
function flyTo(from: V3, velocity: V3, distance: number): V3 {
  const p = { ...from };
  const v = { ...velocity };
  for (let t = 0; t < 5; t += 0.001) {
    stepFlight(p, v, G, 0.001);
    if (Math.hypot(p.x - from.x, p.z - from.z) >= distance) return p;
  }
  return p;
}

describe('aimVelocity', () => {
  it('lands on a target 30 m away on the same level', () => {
    const v = aimVelocity({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 30 }, SPEED, G);
    expect(v).not.toBeNull();
    expect(Math.hypot(v!.x, v!.y, v!.z)).toBeCloseTo(SPEED, 5);
    const end = flyTo({ x: 0, y: 1.5, z: 0 }, v!, 30);
    expect(end.y).toBeCloseTo(1.5, 1);
  });

  it('lands on a target far below (an archer on a rampart)', () => {
    const from = { x: 0, y: 15.5, z: 0 };
    const to = { x: 20, y: 1.2, z: 20 };
    const v = aimVelocity(from, to, SPEED, G)!;
    const end = flyTo(from, v, Math.hypot(20, 20));
    expect(end.y).toBeCloseTo(1.2, 1);
    expect(end.x).toBeCloseTo(20, 0);
  });

  it('takes the flatter of the two arcs', () => {
    const v = aimVelocity({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 30 }, SPEED, G)!;
    expect(v.y).toBeLessThan(Math.hypot(v.x, v.z));
  });

  it('reports out of range', () => {
    expect(aimVelocity({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 400 }, SPEED, G)).toBeNull();
  });
});

describe('leadAim', () => {
  const from = { x: 0, y: 1.5, z: 0 };
  const at = { x: 20, y: 1.2, z: 20 };

  it('leads a target running across the line of fire', () => {
    const run = { x: 4.8, y: 0, z: 0 };
    const aim = leadAim(from, at, run, SPEED, G);
    expect(aim.point.x).toBeGreaterThan(at.x + 1);
    // The shot actually meets the runner at the predicted time.
    const end = flyTo(from, aim.velocity, Math.hypot(aim.point.x, aim.point.z));
    const runner = { x: at.x + run.x * aim.flightTime, z: at.z };
    expect(Math.hypot(end.x - runner.x, end.z - runner.z)).toBeLessThan(0.5);
  });

  it('aims at a standing target as plain ballistics', () => {
    const aim = leadAim(from, at, { x: 0, y: 0, z: 0 }, SPEED, G);
    expect(aim.point).toEqual(at);
  });

  it('a partial lead falls short of the runner by the missing share', () => {
    const run = { x: 5, y: 0, z: 0 };
    const full = leadAim(from, at, run, SPEED, G, 1);
    const part = leadAim(from, at, run, SPEED, G, 0.5);
    expect(part.point.x - at.x).toBeCloseTo((full.point.x - at.x) / 2, 0);
  });

  it('lobs toward a target out of range instead of failing', () => {
    const aim = leadAim(from, { x: 0, y: 0, z: 500 }, { x: 0, y: 0, z: 0 }, SPEED, G);
    expect(aim.velocity.z).toBeGreaterThan(0);
  });
});

describe('spread', () => {
  const v = { x: 0, y: 0, z: 35 };

  it('keeps speed and stays inside the cone', () => {
    for (let i = 0; i < 50; i++) {
      const s = spread(v, 0.05, i / 50, (i * 7) % 50 / 50);
      expect(Math.hypot(s.x, s.y, s.z)).toBeCloseTo(35, 6);
      const off = Math.acos(s.z / 35);
      expect(off).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });

  it('is a no-op without an angle', () => {
    expect(spread(v, 0, 0.5, 0.5)).toEqual(v);
  });
});

describe('segmentHitsCylinder', () => {
  const base = { x: 0, y: 0, z: 0 };

  it('hits a body crossed at chest height', () => {
    const t = segmentHitsCylinder({ x: -3, y: 1.2, z: 0 }, { x: 3, y: 1.2, z: 0 }, base, 0.4, 1.8);
    expect(t).toBeCloseTo((3 - 0.4) / 6, 5);
  });

  it('misses over the head and to the side', () => {
    expect(segmentHitsCylinder({ x: -3, y: 2.5, z: 0 }, { x: 3, y: 2.5, z: 0 }, base, 0.4, 1.8)).toBeNull();
    expect(segmentHitsCylinder({ x: -3, y: 1, z: 0.6 }, { x: 3, y: 1, z: 0.6 }, base, 0.4, 1.8)).toBeNull();
  });

  it('misses a segment that stops short', () => {
    expect(segmentHitsCylinder({ x: -3, y: 1, z: 0 }, { x: -1, y: 1, z: 0 }, base, 0.4, 1.8)).toBeNull();
  });

  it('hits from above through the head', () => {
    expect(segmentHitsCylinder({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, base, 0.4, 1.8)).not.toBeNull();
  });
});
