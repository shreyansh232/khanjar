import { describe, expect, it } from 'vitest';
import { HALL } from '../world/fortPalaceRooms';
import { inTheDark, neverSaw, throughLattice } from './darkHall';

const hall = { x: -140, y: 0, z: -20 };
const court = { x: -140, y: 0, z: 0 };
const { x0, x1, z0, z1 } = HALL.lattice;
const under = (y: number) => ({ x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 });

describe('the dark hall', () => {
  it('is dark for whoever looks from it or into it', () => {
    expect(inTheDark(hall, court)).toBe(true);
    expect(inTheDark(court, hall)).toBe(true);
    expect(inTheDark(court, court)).toBe(false);
  });

  it('knows a man who comes down through its roof from one who stands on its floor or its sacks', () => {
    expect(throughLattice(under(4))).toBe(true);
    for (const y of [0, 1.6, 6]) expect(throughLattice(under(y)), `${y}`).toBe(false);
    expect(throughLattice({ ...under(4), x: x1 + 1 })).toBe(false);
  });

  it('leaves him not knowing who it was, struck from above or from behind by one who came that way', () => {
    expect(neverSaw('drop', false, true, false)).toBe(true);
    expect(neverSaw('stealth', true, true, true)).toBe(true);
    expect(neverSaw('stealth', false, true, true)).toBe(false);
    expect(neverSaw('stealth', true, false, true)).toBe(false);
    expect(neverSaw('stealth', true, true, false)).toBe(false);
  });
});
