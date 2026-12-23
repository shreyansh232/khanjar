import { describe, expect, it } from 'vitest';
import { trianglesForBones } from './rig';

describe('trianglesForBones', () => {
  // Four vertices: 0 and 1 driven by bone 5 (head), 2 by bone 5 mostly, 3 by bone 1 (spine).
  const skinIndex = [5, 1, 0, 0, 5, 0, 0, 0, 1, 5, 0, 0, 1, 0, 0, 0];
  const skinWeight = [1, 0, 0, 0, 0.9, 0.1, 0, 0, 0.3, 0.7, 0, 0, 1, 0, 0, 0];

  it('keeps only triangles fully driven by the kept bones', () => {
    const index = [0, 1, 2, 1, 2, 3];
    expect(trianglesForBones(index, skinIndex, skinWeight, new Set([5]))).toEqual([0, 1, 2]);
  });

  it('returns nothing when no bone is kept', () => {
    expect(trianglesForBones([0, 1, 2], skinIndex, skinWeight, new Set())).toEqual([]);
  });
});
