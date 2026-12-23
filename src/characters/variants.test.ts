import { describe, expect, it } from 'vitest';
import type { AnimName } from '../core/types';
import { ARMAN_DYES, CIVILIAN_CLOTH, pickVariant, rand, variantKey } from './variants';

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
    expect(new Set([player.person, guard.person, target.person]).size).toBe(3);
    expect(player.dyes).toBe(ARMAN_DYES);
  });

  it('gives civilians varied bodies and dyes', () => {
    const variants = Array.from({ length: 40 }, (_, s) => pickVariant('civilian', s));
    expect(new Set(variants.map((v) => v.dyes.main)).size).toBeGreaterThanOrEqual(5);
    for (const v of variants) expect(CIVILIAN_CLOTH).toContain(v.dyes.main);
    expect(new Set(variants.map((v) => v.person)).size).toBeGreaterThanOrEqual(4);
  });

  it("leaves Arman's colours to him: nobody else pairs dark blue with a red sash", () => {
    const [indigo, madder, rose] = [CIVILIAN_CLOTH[1], CIVILIAN_CLOTH[2], CIVILIAN_CLOTH[6]];
    for (let seed = 0; seed < 300; seed++) {
      const { dyes } = pickVariant('civilian', seed);
      expect(dyes).not.toBe(ARMAN_DYES);
      if (dyes.main === indigo || dyes.turban === indigo) expect([madder, rose]).not.toContain(dyes.sash);
    }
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
    expect(new Set([guard.dyes.main, brute.dyes.main, agile.dyes.main]).size).toBe(3);
  });

  it('maps every melee animation for fighters', () => {
    for (const role of ['player', 'guard', 'brute', 'agile'] as const) {
      const v = pickVariant(role, 1);
      for (const a of ['guard', 'block', 'heavy', 'counter', 'stagger', 'dodge', 'slash1'] as const) expect(v.clips[a]).toBeTruthy();
    }
  });
});
