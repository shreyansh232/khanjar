import { describe, expect, it } from 'vitest';
import { clearOfHud, distanceScale, hintStrength, overlapping, toScreen, trailStrength } from './project';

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

describe('trailStrength', () => {
  const place = { x: 4, y: 0, z: -2 };
  const at = (metres: number) => trailStrength({ x: place.x + metres, y: 0, z: place.z }, place);

  it('keeps the last-seen mark off him while he is still at the place', () => {
    expect([at(0), at(1.5), at(3)]).toEqual([0, 0, 0]);
  });

  it('fades it in as he leaves', () => {
    expect(at(4.5)).toBeCloseTo(0.5);
    expect([at(6), at(40)]).toEqual([1, 1]);
  });

  it('shows it from a roof above the place', () => {
    expect(trailStrength({ x: place.x, y: 7, z: place.z }, place)).toBe(1);
  });
});

describe('overlapping', () => {
  it('drops a label lying over a more important one, and only that', () => {
    expect(overlapping([{ x: 100, y: 100 }, { x: 160, y: 110 }, { x: 100, y: 200 }])).toEqual([false, true, false]);
  });
});

describe('clearOfHud', () => {
  it('lifts a pinned marker off the health block, and leaves the rest of the bottom edge to it', () => {
    expect(clearOfHud(84, 636, 1280, 720)).toBe(500);
    expect(clearOfHud(640, 636, 1280, 720)).toBe(636);
  });
  it('keeps it below the cards along the top and the mini-map', () => {
    expect(clearOfHud(640, 84, 1280, 720)).toBe(150);
    expect(clearOfHud(1196, 84, 1280, 720)).toBe(250);
  });
});
