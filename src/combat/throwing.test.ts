import { describe, expect, it } from 'vitest';
import { KnifeKit, pickThrowTarget } from './throwing';
import { RANGED } from './tuning';

describe('KnifeKit', () => {
  it('starts with a few and runs dry', () => {
    const kit = new KnifeKit();
    expect(kit.count).toBe(RANGED.knife.start);
    for (let i = 0; i < RANGED.knife.start; i++) expect(kit.take()).toBe(true);
    expect(kit.take()).toBe(false);
    expect(kit.count).toBe(0);
  });

  it('refills up to the cap and reports what fit', () => {
    const kit = new KnifeKit();
    expect(kit.add(10)).toBe(RANGED.knife.max - RANGED.knife.start);
    expect(kit.full).toBe(true);
    expect(kit.add(1)).toBe(0);
    kit.reset();
    expect(kit.count).toBe(RANGED.knife.start);
  });
});

describe('pickThrowTarget', () => {
  const from = { x: 0, z: 0 };
  const seen = (): boolean => true;
  // Camera looks along +Z (yaw 0).
  const at = (who: string, x: number, z: number) => ({ who, x, z });

  it('picks the victim nearest the camera line', () => {
    const list = [at('left', -5, 20), at('ahead', 1, 20), at('right', 8, 20)];
    expect(pickThrowTarget(from, 0, list, seen)).toBe('ahead');
  });

  it('ignores victims outside the cone, beyond range, or out of sight', () => {
    expect(pickThrowTarget(from, 0, [at('side', 20, 20)], seen)).toBeNull();
    expect(pickThrowTarget(from, 0, [at('far', 0, RANGED.knife.range + 1)], seen)).toBeNull();
    expect(pickThrowTarget(from, 0, [at('walled', 0, 10)], () => false)).toBeNull();
  });

  it('skips a blocked victim for the next best', () => {
    const list = [at('walled', 0, 10), at('next', 2, 12)];
    expect(pickThrowTarget(from, 0, list, (who) => who !== 'walled')).toBe('next');
  });

  it('prefers the closer of two equally aligned victims', () => {
    expect(pickThrowTarget(from, 0, [at('far', 0, 22), at('near', 0, 8)], seen)).toBe('near');
  });

  it('follows the camera yaw', () => {
    const list = [at('east', 20, 0), at('north', 0, 20)];
    expect(pickThrowTarget(from, Math.PI / 2, list, seen)).toBe('east');
  });
});
