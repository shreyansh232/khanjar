import { describe, expect, it } from 'vitest';
import { pickVariant } from '../../characters/variants';
import { PRISONER_LOOKS } from '../../game/prisoners';
import { SEED } from './shared';

const MADDER = 0x8a2f26;
const OFF_WHITE = 0xd6ccb4;
const INDIGO = 0x2c3c66;
const TURMERIC = 0xb98f3a;

/** A seed is only a number: when the wardrobe changes it can turn an official into a labourer without a word. */
describe('the people of the story', () => {
  const look = (seed: number): ReturnType<typeof pickVariant> => pickVariant('civilian', seed);

  it("dresses Arman's father as a man of rank", () => {
    expect(look(SEED.father)).toMatchObject({ person: 'man_jama', dyes: { main: MADDER, turban: OFF_WHITE } });
  });

  it('makes Dayaram an old man in white, not in the blue that Arman wears', () => {
    expect(look(SEED.elder)).toMatchObject({ person: 'man_old', dyes: { main: INDIGO, turban: OFF_WHITE } });
  });

  it('puts working men in the cells, and the same mason on the roof afterwards', () => {
    for (const seed of PRISONER_LOOKS) expect(look(seed).person).toBe('man_dhoti');
    expect(PRISONER_LOOKS.at(-1)).toBe(SEED.mason);
  });

  it('gives the clerk the coat he wears at the desk', () => {
    expect(look(SEED.clerk)).toMatchObject({ person: 'man_jama', dyes: { main: TURMERIC } });
  });
});
