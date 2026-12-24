import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ringOfJets, waterJets } from './fountain';

describe('the fountain', () => {
  const jets = ringOfJets(6, [0, 3, 0], 0.1, 0.5, 2.9, 2.2);

  it('throws every jet out by its reach and lets it land on the water', () => {
    const box = new Box3().setFromObject(waterJets(jets));
    expect(box.max.x).toBeCloseTo(0.6, 1);
    expect(box.min.y).toBeCloseTo(2.2, 1);
  });

  it('rises no higher than its speed takes it', () => {
    const box = new Box3().setFromObject(waterJets(jets));
    expect(box.max.y).toBeCloseTo(3 + 2.9 ** 2 / (2 * 9.8), 1);
  });
});
