import { describe, expect, it } from 'vitest';
// The rooms first: they and the dark hall name each other, and it is they that the game reads first.
import { HALL } from './fortPalaceRooms';
import { hallStores } from './fortDarkHall';
import { Kit } from './fortKit';

describe('the sacks of the dark hall', () => {
  const kit = new Kit();
  hallStores(kit);

  it('stop a man with one plain block a course, and are drawn as sacks over them', () => {
    expect(kit.pieces.filter((piece) => piece.mat)).toEqual([]);
    expect(kit.pieces.every((piece) => piece.hit === 'prop')).toBe(true);
    // Twenty-five courses in the eight heaps and four under the lattice; one more sack is Mukund's seat.
    expect(kit.pieces).toHaveLength(29);
    expect(kit.decos).toHaveLength(30);
  });

  it('are heaped soft under the whole of the broken lattice, 1.6 m high', () => {
    const soft = kit.pieces.filter((piece) => piece.tag === 'fort-sacks.straw').map((piece) => piece.box);
    expect(Math.max(...soft.map((box) => box[4]))).toBeCloseTo(1.6);
    const [x0, , z0, x1, , z1] = soft[soft.length - 1];
    const { lattice } = HALL;
    expect(x0).toBeLessThanOrEqual(lattice.x0);
    expect(x1).toBeGreaterThanOrEqual(lattice.x1);
    expect(z0).toBeLessThanOrEqual(lattice.z0);
    expect(z1).toBeGreaterThanOrEqual(lattice.z1);
  });
});
