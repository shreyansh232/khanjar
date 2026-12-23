import { describe, expect, it } from 'vitest';
import { airCutoff, ECHOES, impulse, OPEN_AIR, spaceOf, throughWall, wetness } from './acoustics';

describe('spaceOf', () => {
  it('tells the kinds of space in the city apart', () => {
    expect(spaceOf({ sky: 1, width: 25, narrow: 25, ceiling: 25 })).toBe('open');
    expect(spaceOf({ sky: 0.7, width: 12, narrow: 7, ceiling: 25 })).toBe('street');
    expect(spaceOf({ sky: 0.9, width: 15, narrow: 14, ceiling: 25 })).toBe('court');
    expect(spaceOf({ sky: 0, width: 9, narrow: 6, ceiling: 7 })).toBe('hall');
    expect(spaceOf({ sky: 0, width: 4, narrow: 3.5, ceiling: 3 })).toBe('room');
    expect(spaceOf({ sky: 0.1, width: 9, narrow: 2, ceiling: 2.6 })).toBe('tunnel');
  });
});

describe('distance and walls', () => {
  it('leaves near sounds alone and dulls far ones', () => {
    expect(airCutoff(2)).toBe(OPEN_AIR);
    expect(airCutoff(20)).toBeLessThan(airCutoff(8));
    expect(airCutoff(500)).toBeGreaterThan(1000);
  });
  it('muffles through a wall and passes everything through open air', () => {
    expect(throughWall(1)).toEqual({ gain: 1, cutoff: OPEN_AIR });
    expect(throughWall(0).cutoff).toBeCloseTo(650);
    expect(throughWall(0).gain).toBeLessThan(0.5);
    expect(throughWall(0.5).cutoff).toBeGreaterThan(throughWall(0).cutoff);
  });
  it('gives far sounds more echo', () => {
    expect(wetness('hall', 20)).toBeGreaterThan(wetness('hall', 2));
    expect(wetness('tunnel', 2)).toBeGreaterThan(wetness('open', 2));
  });
});

describe('impulse', () => {
  let seed = 1;
  const random = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const energy = (x: Float32Array): number => x.reduce((s, v) => s + v * v, 0);

  it('has unit energy, starts late and dies away', () => {
    const samples = impulse(ECHOES.hall, 8000, random);
    expect(energy(samples)).toBeCloseTo(1, 3);
    expect(energy(samples.slice(0, Math.floor(ECHOES.hall.delay * 8000)))).toBe(0);
    expect(energy(samples.slice(-1600))).toBeLessThan(energy(samples.slice(0, 1600)) / 100);
  });
  it('rings longer in a hall than in a room', () => {
    expect(impulse(ECHOES.hall, 8000, random).length).toBeGreaterThan(impulse(ECHOES.room, 8000, random).length * 2);
  });
});
