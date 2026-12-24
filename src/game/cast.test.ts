import { describe, expect, it } from 'vitest';
import { ARMAN_DYES, pickVariant } from '../characters/variants';
import { SEED } from '../story/scripts/shared';
import { DYE, PRISONERS, seedOf, wearsThat } from './cast';

describe('the people of the story', () => {
  it('finds somebody who looks as described, and always the same man', () => {
    const looks = { person: 'man_jama', coat: DYE.MADDER, turban: DYE.COTTON } as const;
    expect(wearsThat(seedOf(looks), looks)).toBe(true);
    expect(seedOf(looks)).toBe(seedOf(looks));
  });

  it('says so when the wardrobe has nobody of the kind', () => {
    expect(() => seedOf({ person: 'man_jama', coat: ARMAN_DYES.main })).toThrow('Nobody in the wardrobe');
  });

  it('puts three different men in the cells, and the mason among them on the roof afterwards', () => {
    expect(new Set(PRISONERS).size).toBe(3);
    expect(PRISONERS).toContain(SEED.mason);
  });

  it('does not dress Dayaram in the blue turban and shawl that Arman wears', () => {
    const { turban, second } = pickVariant('civilian', SEED.elder).dyes;
    expect([turban, second]).toEqual([DYE.COTTON, DYE.COTTON]);
  });
});
