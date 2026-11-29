import { describe, expect, it } from 'vitest';
import { castsShadow, lodStep, newLodState, updateInterval, type LodView } from './animationLod';

const near: LodView = { distance: 5, onScreen: true, priority: false };

describe('animation LOD', () => {
  it('updates near characters every frame', () => {
    const s = newLodState();
    for (let i = 0; i < 5; i++) expect(lodStep(s, 0.016, near)).toBeCloseTo(0.016);
  });

  it('thins updates with distance', () => {
    expect(updateInterval({ ...near, distance: 20 })).toBe(2);
    expect(updateInterval({ ...near, distance: 40 })).toBe(4);
  });

  it('banks skipped time so playback speed is unchanged', () => {
    const s = newLodState();
    const far = { ...near, distance: 40 };
    const fed = [0, 0, 0, 0].map(() => lodStep(s, 0.02, far));
    expect(fed.slice(0, 3)).toEqual([0, 0, 0]);
    expect(fed[3]).toBeCloseTo(0.08);
  });

  it('catches off-screen characters up only occasionally', () => {
    const s = newLodState();
    const hidden = { ...near, onScreen: false };
    let updates = 0;
    for (let i = 0; i < 16; i++) if (lodStep(s, 0.016, hidden) > 0) updates++;
    expect(updates).toBe(2);
  });

  it('never throttles priority characters, however far or hidden', () => {
    const s = newLodState();
    const view = { distance: 80, onScreen: false, priority: true };
    for (let i = 0; i < 5; i++) expect(lodStep(s, 0.016, view)).toBeGreaterThan(0);
  });

  it('staggers characters through the phase', () => {
    const far = { ...near, distance: 40 };
    const first = lodStep(newLodState(0), 0.016, far);
    const later = lodStep(newLodState(3), 0.016, far);
    expect(first).toBe(0);
    expect(later).toBeGreaterThan(0);
  });

  it('drops shadows beyond 20 m and brings them back with hysteresis', () => {
    expect(castsShadow(10, false)).toBe(true);
    expect(castsShadow(22, false)).toBe(false);
    expect(castsShadow(22, true)).toBe(true);
    expect(castsShadow(26, true)).toBe(false);
  });
});
