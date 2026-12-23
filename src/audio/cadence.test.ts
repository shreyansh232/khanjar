import { describe, expect, it } from 'vitest';
import { footstepFor, landingFor } from './banks';
import { StrideTracker } from './cadence';

/** Walks `seconds` at `speed` m/s in 60 fps frames and counts footfalls. */
function stepsOver(gait: 'walk' | 'run', speed: number, seconds: number): number {
  const tracker = new StrideTracker();
  tracker.advance(0, 'idle');
  let steps = 0;
  for (let i = 0; i < seconds * 60; i++) steps += tracker.advance(speed / 60, gait);
  return steps;
}

describe('StrideTracker', () => {
  it('steps once per stride of distance', () => {
    expect(stepsOver('walk', 1.4, 5)).toBeGreaterThanOrEqual(10);
    expect(stepsOver('walk', 1.4, 5)).toBeLessThanOrEqual(11);
  });
  it('steps faster when running', () => {
    expect(stepsOver('run', 5.5, 3)).toBeGreaterThan(stepsOver('walk', 1.8, 3));
  });
  it('is silent when standing still or idle', () => {
    expect(stepsOver('walk', 0, 3)).toBe(0);
    const tracker = new StrideTracker();
    expect(tracker.advance(5, 'idle')).toBe(0);
  });
});

describe('surface banks', () => {
  it('gives each surface a fitting sound: packed earth in the bazaar, flagstone in the fort', () => {
    expect(footstepFor('street', false).bank).toBe('step_dirt');
    expect(footstepFor('street', true).bank).toBe('step_stone');
    expect(footstepFor('plank', false).bank).toBe('step_wood');
    expect(footstepFor('roof', false).bank).not.toBe(footstepFor('street', false).bank);
    expect(landingFor('plank')).toBe('land_wood');
  });
});
