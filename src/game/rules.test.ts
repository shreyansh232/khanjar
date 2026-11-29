import { describe, expect, it } from 'vitest';
import { SAFEHOUSE } from '../world/layout';
import { canStrike, isLive, onSafehouseRoof, transition } from './rules';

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
    expect(canStrike('stalk', true, 1.5)).toBe(true);
    expect(canStrike('stalk', true, 2.5)).toBe(false);
    expect(canStrike('stalk', false, 1)).toBe(false);
    expect(canStrike('escape', true, 1)).toBe(false);
  });
  it('detects the safehouse roof but not the street below', () => {
    expect(onSafehouseRoof({ x: SAFEHOUSE.x + 1, y: SAFEHOUSE.y, z: SAFEHOUSE.z })).toBe(true);
    expect(onSafehouseRoof({ x: SAFEHOUSE.x, y: 0, z: SAFEHOUSE.z })).toBe(false);
    expect(onSafehouseRoof({ x: SAFEHOUSE.x + 4, y: SAFEHOUSE.y, z: SAFEHOUSE.z })).toBe(false);
  });
});
