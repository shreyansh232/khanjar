// Losing the hunt: twenty seconds out of sight, who hunts, where they look and what they call.
import { describe, expect, it } from 'vitest';
import { bandOf, Calls, CALLS, LostClock, searchSpot, type Chased, type Hunter } from './huntRules';

describe('out of sight', () => {
  it('counts only unbroken time, and twenty seconds of it loses them', () => {
    const clock = new LostClock();
    for (let i = 0; i < 190; i++) clock.tick(0.1, false);
    expect(clock.lost).toBe(false);
    expect(clock.share).toBeCloseTo(0.95);
    clock.tick(0.1, true);
    expect(clock.share).toBe(0);
    expect(clock.seen).toBe(true);
    for (let i = 0; i < 201; i++) clock.tick(0.1, false);
    expect(clock.lost).toBe(true);
    expect(clock.share).toBe(1);
  });
});

const man = (x: number, over: Partial<{ alive: boolean; archetype: string; y: number }> = {}): Hunter =>
  ({ alive: over.alive ?? true, archetype: over.archetype ?? 'regular', position: { x, y: over.y ?? 0, z: 0 } });

describe('the hunt', () => {
  const seen = { x: 0, y: 0, z: 0 };

  it('is the captain and the men nearest where he was last seen', () => {
    const captain = man(50, { archetype: 'brute' });
    const near = [man(5), man(10), man(20), man(30)];
    const band = bandOf([near[3], captain, near[1], near[0], near[2]], seen, captain);
    expect(band).toEqual([captain, near[0], near[1], near[2]]);
  });

  it('leaves the dead, the bowmen, the men up high and those far off where they are', () => {
    const captain = man(5, { alive: false });
    const fit = man(40);
    const band = bandOf([captain, man(1, { alive: false }), man(2, { archetype: 'archer' }), man(3, { y: 6 }), man(70), fit], seen, captain);
    expect(band).toEqual([fit]);
  });

  it('combs outward from where he was, and never far', () => {
    const reach = (leg: number): number => {
      const spot = searchSpot(seen, 3, leg);
      return Math.hypot(spot.x, spot.z);
    };
    expect(reach(0)).toBeCloseTo(0);
    expect(reach(1)).toBeCloseTo(5);
    expect(reach(9)).toBeCloseTo(16);
    expect(searchSpot(seen, 1, 2)).not.toEqual(searchSpot(seen, 2, 2));
  });
});

describe('what they call', () => {
  const calls = new Calls();
  const run = (seconds: number, over: Partial<Chased>, from = 0): string[] => {
    const heard: string[] = [];
    for (let t = 0.1; t <= seconds; t += 0.1) {
      const call = calls.update(0.1, { seen: false, onRoof: false, lost: false, ...over, unseenFor: over.seen ? 0 : from + t });
      if (call) heard.push(call);
    }
    return heard;
  };

  it('asks, then says what to do, then gives up: each once', () => {
    calls.reset();
    expect(run(5, {})).toEqual([CALLS.which]);
    expect(run(12, {}, 5)).toEqual([CALLS.lanes]);
    expect(run(3, { lost: true }, 20)).toEqual([CALLS.gone]);
  });

  it('cries that they have him again, on a roof or not', () => {
    calls.reset();
    run(14, {});
    expect(run(1, { seen: true, onRoof: true })).toEqual([CALLS.onRoof]);
    calls.reset();
    run(14, {});
    expect(run(1, { seen: true })).toEqual([CALLS.there]);
  });
});
