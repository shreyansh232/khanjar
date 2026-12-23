import { describe, expect, it } from 'vitest';
import { ambienceMix, fearLevel, landGain, spatialize, tensionLevel, vary } from './mix';

const listener = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };

describe('spatialize', () => {
  it('plays nearby sounds at full level', () => {
    expect(spatialize(listener, { x: 0, y: 0, z: -2 }).gain).toBe(1);
  });
  it('fades with distance and cuts off far away', () => {
    expect(spatialize(listener, { x: 0, y: 0, z: -20 }).gain).toBeCloseTo(0.2);
    expect(spatialize(listener, { x: 0, y: 0, z: -80 }).gain).toBe(0);
  });
  it('pans to the side the source is on', () => {
    expect(spatialize(listener, { x: 10, y: 0, z: 0 }).pan).toBeGreaterThan(0.8);
    expect(spatialize(listener, { x: -10, y: 0, z: 0 }).pan).toBeLessThan(-0.8);
    expect(spatialize(listener, { x: 0, y: 0, z: -10 }).pan).toBeCloseTo(0);
  });
  it('holds a sound at arm’s length when asked, however near its source', () => {
    expect(spatialize(listener, { x: 0, y: 0, z: -1 }, 16).gain).toBeCloseTo(0.25);
    expect(spatialize(listener, { x: 0, y: 0, z: -40 }, 16).gain).toBeCloseTo(0.1);
  });
  it('flips the pan when the listener turns around', () => {
    const behind = { ...listener, fz: 1 };
    expect(spatialize(behind, { x: 10, y: 0, z: 0 }).pan).toBeLessThan(-0.8);
  });
});

describe('levels', () => {
  it('keeps variation within bounds', () => {
    expect(vary(() => 0)).toEqual({ rate: 0.94, gain: 1 });
    expect(vary(() => 1).rate).toBeCloseTo(1.06);
    expect(vary(() => 1).gain).toBeCloseTo(0.85);
  });
  it('scales landings by speed', () => {
    expect(landGain(0)).toBe(0.25);
    expect(landGain(100)).toBe(1);
    expect(landGain(6)).toBeCloseTo(0.75);
  });
  it('swaps crowd for wind as the player climbs', () => {
    const street = ambienceMix(0, false);
    const roof = ambienceMix(8, true);
    expect(street.crowd).toBe(1);
    expect(roof.crowd).toBeLessThan(0.2);
    expect(roof.wind).toBeGreaterThan(street.wind);
    expect(roof.birds).toBeGreaterThan(street.birds);
  });
  it('is silent with nobody fleeing and swells with the number running', () => {
    expect(fearLevel(0)).toBe(0);
    expect(fearLevel(2)).toBeLessThan(fearLevel(6));
    expect(fearLevel(40)).toBe(1);
  });
  it('only builds tension once a guard is suspicious', () => {
    expect(tensionLevel(0.2)).toBe(0);
    expect(tensionLevel(1)).toBe(1);
    expect(tensionLevel(0.65)).toBeCloseTo(0.5);
  });
});
