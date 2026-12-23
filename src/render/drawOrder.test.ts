import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { wholeFirst, type DrawItem } from './drawOrder';

const leaves = new MeshStandardMaterial({ alphaTest: 0.4 });
const hair = new MeshStandardMaterial({ alphaToCoverage: true });
const wall = new MeshStandardMaterial();
const item = (id: number, material: MeshStandardMaterial, z: number, renderOrder = 0): DrawItem => ({ id, material, z, renderOrder, groupOrder: 0 });
const order = (...items: DrawItem[]): number[] => items.sort(wholeFirst).map((i) => i.id);

describe('wholeFirst', () => {
  it('draws walls before leaves and hair, however near those are', () => {
    expect(order(item(1, leaves, 0.1), item(2, hair, 0.2), item(3, wall, 0.9))).toEqual([3, 1, 2]);
  });

  it('draws the nearest of one material first', () => {
    expect(order(item(1, wall, 0.9), item(2, wall, 0.1))).toEqual([2, 1]);
  });

  it('leaves the sky for the very end', () => {
    expect(order(item(1, wall, 0.99, 1000), item(2, leaves, 0.5))).toEqual([2, 1]);
  });
});
