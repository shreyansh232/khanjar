import { describe, expect, it } from 'vitest';
import type { AnimName } from '../core/types';
import { CIVILIAN_CLOTH, pickVariant, rand, variantKey } from './variants';

const ANIMS: AnimName[] = ['idle', 'walk', 'run', 'jump', 'fall', 'climb', 'stab', 'die'];

describe('rand', () => {
  it('is deterministic and in [0, 1)', () => {
    for (let s = 0; s < 200; s++) {
      const r = rand(s, 3);
      expect(r).toBe(rand(s, 3));
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
  });
});

describe('pickVariant', () => {
  it('maps every animation for every role', () => {
    for (const role of ['player', 'civilian', 'guard', 'target'] as const) {
      const v = pickVariant(role, 7);
      for (const a of ANIMS) expect(v.clips[a]).toBeTruthy();
    }
  });

  it('dresses roles distinctly', () => {
    const player = pickVariant('player', 0);
    const guard = pickVariant('guard', 0);
    const target = pickVariant('target', 0);
    expect(player.weapon).toBe('khanjar');
    expect(guard.weapon).toBe('spear');
    expect(['helmet', 'turban']).toContain(guard.headwear);
    expect(target.headwear).toBe('grand_turban');
    expect(target.cloth).toBe(0xf6f1e4);
    expect(player.hide).toContain('Hood');
  });

  it('gives civilians varied palette clothing', () => {
    const variants = Array.from({ length: 40 }, (_, s) => pickVariant('civilian', s));
    const cloth = new Set(variants.map((v) => v.cloth));
    expect(cloth.size).toBeGreaterThanOrEqual(5);
    for (const v of variants) expect(CIVILIAN_CLOTH).toContain(v.cloth);
    expect(new Set(variants.map((v) => v.outfit)).size).toBe(2);
  });

  it('is deterministic per seed and shares cache keys', () => {
    expect(variantKey(pickVariant('civilian', 5))).toBe(variantKey(pickVariant('civilian', 5)));
    const keys = new Set(Array.from({ length: 35 }, (_, s) => variantKey(pickVariant('civilian', s))));
    expect(keys.size).toBeLessThanOrEqual(35);
  });
});

describe('guard archetypes', () => {
  it('builds the brute bigger and the agile guard lighter, both with a talwar to draw', () => {
    const guard = pickVariant('guard', 3);
    const brute = pickVariant('brute', 3);
    const agile = pickVariant('agile', 3);
    expect(brute.height).toBeGreaterThan(guard.height);
    expect(brute.girth).toBeGreaterThan(1);
    expect(agile.girth).toBeLessThan(1);
    for (const v of [guard, brute, agile]) expect(v.swordLength).toBeGreaterThan(0);
    expect(new Set([guard.cloth, brute.cloth, agile.cloth]).size).toBe(3);
  });

  it('maps every melee animation for fighters', () => {
    for (const role of ['player', 'guard', 'brute', 'agile'] as const) {
      const v = pickVariant(role, 1);
      for (const a of ['guard', 'block', 'heavy', 'counter', 'stagger', 'dodge', 'slash1'] as const) expect(v.clips[a]).toBeTruthy();
    }
  });
});
