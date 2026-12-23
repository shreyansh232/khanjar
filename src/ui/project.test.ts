import { describe, expect, it } from 'vitest';
import { distanceScale, hintStrength, overlapping, toScreen } from './project';

describe('toScreen', () => {
  it('maps the centre of NDC to the centre of the screen', () => {
    expect(toScreen({ x: 0, y: 0, z: 0.5 }, 800, 600, 20)).toEqual({ x: 400, y: 300, onScreen: true });
  });
  it('maps +y to the top', () => {
    expect(toScreen({ x: 0, y: 1, z: 0.5 }, 800, 600, 0).y).toBe(0);
  });
  it('clamps off-screen points to the margin', () => {
    const p = toScreen({ x: 3, y: 0, z: 0.5 }, 800, 600, 20);
    expect(p).toEqual({ x: 780, y: 300, onScreen: false });
  });
  it('flips points behind the camera onto the opposite edge', () => {
    const p = toScreen({ x: 0.5, y: 0.2, z: 1.5 }, 800, 600, 20);
    expect(p).toEqual({ x: 20, y: 420, onScreen: false });
  });
  it('drops points straight behind to the bottom edge', () => {
    expect(toScreen({ x: 0.1, y: -0.3, z: 1.5 }, 800, 600, 20).y).toBe(580);
  });
});

describe('distanceScale', () => {
  it('shrinks with distance within bounds', () => {
    expect(distanceScale(5)).toBe(1.3);
    expect(distanceScale(14)).toBeCloseTo(1);
    expect(distanceScale(200)).toBe(0.7);
  });
});

describe('hintStrength', () => {
  const here = { x: 0, y: 0, z: 0 };

  it('marks what is close, fades it towards 35 m and drops it beyond', () => {
    expect(hintStrength(here, { x: 10, y: 0, z: 0 })).toBe(1);
    const far = hintStrength(here, { x: 30, y: 0, z: 0 });
    expect(far).toBeGreaterThan(0);
    expect(far).toBeLessThan(0.5);
    expect(hintStrength(here, { x: 168, y: 0, z: 0 })).toBe(0);
  });

  it('keeps quiet about another storey', () => {
    expect(hintStrength(here, { x: 5, y: 14, z: 0 })).toBe(0);
    expect(hintStrength(here, { x: 5, y: 2, z: 0 })).toBe(1);
  });
});

describe('overlapping', () => {
  it('drops a label lying over a more important one, and only that', () => {
    expect(overlapping([{ x: 100, y: 100 }, { x: 160, y: 110 }, { x: 100, y: 200 }])).toEqual([false, true, false]);
  });
});
