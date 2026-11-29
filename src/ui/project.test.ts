import { describe, expect, it } from 'vitest';
import { distanceScale, toScreen } from './project';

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
