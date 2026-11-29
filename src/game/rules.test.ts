import { describe, expect, it } from 'vitest';
import { SAFEHOUSE } from '../world/layout';
import { canStrike, isLive, nearestWithin, onSafehouseRoof, transition } from './rules';

describe('transition', () => {
  it('walks the full contract', () => {
    let s = transition('title', 'begin');
    expect(s).toBe('stalk');
    s = transition(s, 'targetKilled');
    expect(s).toBe('escape');
    expect(transition(s, 'reachedSafehouse')).toBe('complete');
  });
  it('fails when caught during stalk or escape', () => {
    expect(transition('stalk', 'caught')).toBe('failed');
    expect(transition('escape', 'caught')).toBe('failed');
  });
  it('restarts into stalk from anywhere but the title', () => {
    for (const s of ['stalk', 'escape', 'complete', 'failed'] as const) expect(transition(s, 'restart')).toBe('stalk');
    expect(transition('title', 'restart')).toBe('title');
  });
  it('ignores events that do not apply', () => {
    expect(transition('stalk', 'reachedSafehouse')).toBe('stalk');
    expect(transition('complete', 'caught')).toBe('complete');
  });
});

describe('rules', () => {
  it('is live only while stalking or escaping', () => {
    expect([isLive('title'), isLive('stalk'), isLive('escape'), isLive('failed')]).toEqual([false, true, true, false]);
  });
  it('allows a strike only in range on a living target during stalk', () => {
    expect(canStrike('stalk', 1.5)).toBe(true);
    expect(canStrike('escape', 1)).toBe(true);
    expect(canStrike('stalk', 2.5)).toBe(false);
    expect(canStrike('title', 1)).toBe(false);
    expect(canStrike('failed', 1)).toBe(false);
  });
  it('detects the safehouse roof but not the street below', () => {
    expect(onSafehouseRoof({ x: SAFEHOUSE.x + 1, y: SAFEHOUSE.y, z: SAFEHOUSE.z })).toBe(true);
    expect(onSafehouseRoof({ x: SAFEHOUSE.x, y: 0, z: SAFEHOUSE.z })).toBe(false);
    expect(onSafehouseRoof({ x: SAFEHOUSE.x + 4, y: SAFEHOUSE.y, z: SAFEHOUSE.z })).toBe(false);
  });
});

describe('nearestWithin', () => {
  const points = [{ x: 3, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 1.5 }];

  it('picks the closest point inside the range', () => {
    expect(nearestWithin({ x: 0, z: 0 }, points, 1.8)).toBe(1);
  });

  it('returns -1 when nobody is in range', () => {
    expect(nearestWithin({ x: 10, z: 10 }, points, 1.8)).toBe(-1);
    expect(nearestWithin({ x: 0, z: 0 }, [], 1.8)).toBe(-1);
  });
});
