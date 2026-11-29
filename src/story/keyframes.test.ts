import { describe, expect, it } from 'vitest';
import { DEFAULT_FOV, ease, followAngle, sampleCamera, turnBy, type CameraKey } from './keyframes';

const KEYS: CameraKey[] = [
  { t: 0, pos: [0, 0, 0], look: [0, 0, 10], fov: 40 },
  { t: 2, pos: [10, 2, 0], look: [10, 0, 10] },
];

describe('ease', () => {
  it('starts at 0 and ends at 1 for every curve', () => {
    for (const kind of ['linear', 'in', 'out', 'inOut'] as const) {
      expect(ease(kind, 0)).toBeCloseTo(0);
      expect(ease(kind, 1)).toBeCloseTo(1);
    }
  });

  it('clamps outside 0..1', () => {
    expect(ease('inOut', -1)).toBe(0);
    expect(ease('inOut', 3)).toBe(1);
  });

  it('inOut is symmetric and passes the midpoint at half time', () => {
    expect(ease('inOut', 0.5)).toBeCloseTo(0.5);
    expect(ease('inOut', 0.2) + ease('inOut', 0.8)).toBeCloseTo(1);
  });

  it('out is ahead of linear, in is behind', () => {
    expect(ease('out', 0.3)).toBeGreaterThan(0.3);
    expect(ease('in', 0.3)).toBeLessThan(0.3);
  });
});

describe('sampleCamera', () => {
  it('holds the first key before it and the last after it', () => {
    expect(sampleCamera(KEYS, -1).pos).toEqual([0, 0, 0]);
    expect(sampleCamera(KEYS, 5).pos).toEqual([10, 2, 0]);
    expect(sampleCamera(KEYS, 5).fov).toBe(DEFAULT_FOV);
  });

  it('interpolates position, look-at and fov between keys', () => {
    const mid = sampleCamera(KEYS, 1, 'linear');
    expect(mid.pos).toEqual([5, 1, 0]);
    expect(mid.look).toEqual([5, 0, 10]);
    expect(mid.fov).toBeCloseTo((40 + DEFAULT_FOV) / 2);
  });

  it('eases: the default curve lags linear early in the move', () => {
    expect(sampleCamera(KEYS, 0.4).pos[0]).toBeLessThan(sampleCamera(KEYS, 0.4, 'linear').pos[0]);
  });

  it('a single key is a locked-off shot', () => {
    expect(sampleCamera([KEYS[0]], 3).look).toEqual([0, 0, 10]);
  });

  it('needs at least one key', () => {
    expect(() => sampleCamera([], 0)).toThrow();
  });
});

describe('followAngle', () => {
  it('moves part of the way toward the goal each frame and settles on it', () => {
    let a = 0;
    a = followAngle(a, 1, 3, 0.1);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1);
    for (let i = 0; i < 200; i++) a = followAngle(a, 1, 3, 0.1);
    expect(a).toBeCloseTo(1);
  });

  it('turns the short way across ±π', () => {
    expect(followAngle(3, -3, 3, 0.1)).toBeGreaterThan(3);
  });
});

describe('turnBy', () => {
  it('maps local ahead (+Z) onto the facing direction', () => {
    const [x, , z] = turnBy([0, 0, 2], Math.PI / 2);
    expect(x).toBeCloseTo(2);
    expect(z).toBeCloseTo(0);
  });

  it('keeps height and leaves a zero turn alone', () => {
    expect(turnBy([1, 5, 2], 0)).toEqual([1, 5, 2]);
  });
});
