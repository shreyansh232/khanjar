import { describe, expect, it } from 'vitest';
import { chestHeight, DETECTION, countWithin, detectionRate, inViewCone, isBlended, seenAt, stepMeter, type PlayerExposure } from './detection';

const origin = { x: 0, z: 0 };
const exposure = (over: Partial<PlayerExposure>): PlayerExposure => ({
  distance: 6, gait: 'walk', mode: 'ground', onRoof: false, blended: false, ...over,
});

describe('inViewCone', () => {
  it('sees straight ahead within range', () => {
    expect(inViewCone(origin, 0, { x: 0, z: 10 })).toBe(true);
  });
  it('misses points behind or beyond range', () => {
    expect(inViewCone(origin, 0, { x: 0, z: -5 })).toBe(false);
    expect(inViewCone(origin, 0, { x: 0, z: DETECTION.range + 1 })).toBe(false);
  });
  it('uses a 110 degree cone', () => {
    expect(inViewCone(origin, 0, { x: Math.tan((50 * Math.PI) / 180), z: 1 })).toBe(true);
    expect(inViewCone(origin, 0, { x: Math.tan((60 * Math.PI) / 180), z: 1 })).toBe(false);
  });
  it('respects facing', () => {
    expect(inViewCone(origin, Math.PI / 2, { x: 5, z: 0 })).toBe(true);
  });
});

describe('detectionRate', () => {
  it('fills faster when closer', () => {
    expect(detectionRate(exposure({ distance: 3 }))).toBeGreaterThan(detectionRate(exposure({ distance: 12 })));
  });
  it('doubles for running relative to the base and is slower idle', () => {
    const walk = detectionRate(exposure({ gait: 'walk' }));
    expect(detectionRate(exposure({ gait: 'run' }))).toBeGreaterThan(walk * 2);
    expect(detectionRate(exposure({ gait: 'idle' }))).toBeLessThan(walk);
  });
  it('is faster on a roof', () => {
    expect(detectionRate(exposure({ onRoof: true }))).toBeCloseTo(detectionRate(exposure({})) * 1.5);
  });
  it('blended players are only noticed up close', () => {
    expect(detectionRate(exposure({ blended: true, distance: 6 }))).toBe(0);
    expect(detectionRate(exposure({ blended: true, distance: 3 }))).toBeGreaterThan(0);
  });
  it('ignores the dead and the far away', () => {
    expect(detectionRate(exposure({ mode: 'dead' }))).toBe(0);
    expect(detectionRate(exposure({ distance: 40 }))).toBe(0);
  });
});

describe('a passer-by in a public street', () => {
  const rate = (over: Partial<PlayerExposure>) => detectionRate(exposure({ passerBy: true, ...over }));
  it('may walk or stand in full view of the watch, and is minded only close up', () => {
    for (const gait of ['walk', 'idle', 'sneak'] as const) expect(rate({ distance: 4, gait })).toBe(0);
    expect(rate({ distance: 2 })).toBeGreaterThan(0);
    expect(rate({ distance: 2 })).toBeLessThan(detectionRate(exposure({ distance: 2 })) / 2);
  });
  it('is nobody among people, however near', () => {
    expect(rate({ distance: 1, blended: true })).toBe(0);
  });
  it('draws the eye by running, from farther off', () => {
    expect(rate({ distance: 8, gait: 'run' })).toBe(0);
    expect(rate({ distance: 6, gait: 'run' })).toBeGreaterThan(rate({ distance: 2 }));
  });
  it('is no passer-by on a wall or a roof', () => {
    expect(rate({ distance: 12, mode: 'climb' })).toBe(detectionRate(exposure({ distance: 12, mode: 'climb' })));
    expect(rate({ distance: 12, onRoof: true })).toBe(detectionRate(exposure({ distance: 12, onRoof: true })));
  });
});

describe('stepMeter', () => {
  it('fills, decays and clamps', () => {
    expect(stepMeter(0.5, 1, 0.1)).toBeCloseTo(0.6);
    expect(stepMeter(0.5, 0, 1)).toBeCloseTo(0.5 - DETECTION.decayRate);
    expect(stepMeter(0.95, 2, 1)).toBe(1);
    expect(stepMeter(0.1, 0, 1)).toBe(0);
  });
});

describe('blending', () => {
  const crowd = [{ x: 1, z: 0 }, { x: 0, z: 2 }, { x: 5, z: 5 }];
  it('counts civilians within the radius', () => {
    expect(countWithin(origin, crowd, DETECTION.blendRadius)).toBe(2);
  });
  it('requires calm, ground level and two neighbours', () => {
    const base = { mode: 'ground', gait: 'walk', onRoof: false, neighbours: 2 } as const;
    expect(isBlended(base)).toBe(true);
    expect(isBlended({ ...base, gait: 'run' })).toBe(false);
    expect(isBlended({ ...base, gait: 'sneak' })).toBe(false);
    expect(isBlended({ ...base, onRoof: true })).toBe(false);
    expect(isBlended({ ...base, neighbours: 1 })).toBe(false);
    expect(isBlended({ ...base, mode: 'air' })).toBe(false);
  });
});

describe('a man who creeps', () => {
  it('is slower to be noticed than one who walks or stands, and is looked for lower down', () => {
    const rate = (gait: PlayerExposure['gait']) => detectionRate(exposure({ gait }));
    expect(rate('sneak')).toBeLessThan(rate('idle'));
    expect(rate('sneak')).toBeLessThan(rate('walk'));
    expect(chestHeight('sneak')).toBeLessThan(chestHeight('walk') - 0.25);
  });
});

describe('the dark hall', () => {
  it('lets a man be made out only half as far', () => {
    const rate = (distance: number, dark: boolean): number => detectionRate(exposure({ distance: seenAt(distance, dark) }));
    expect(rate(DETECTION.range / 2 + 1, true)).toBe(0);
    expect(rate(DETECTION.range / 2 + 1, false)).toBeGreaterThan(0);
    expect(rate(4, true)).toBe(rate(8, false));
  });
});
