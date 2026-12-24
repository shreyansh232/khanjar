// What fills the open grounds must neither stop a runner nor puzzle him: every heap is a step, a slope or a clear climb,
// and the marks on the ground are nothing but paint.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry, Matrix4 } from 'three';
import type { Batcher } from '../batch';
import type { MaterialKey } from '../materials';
import { NAKHAS_LIFE } from './grounds';
import { agraKit } from './registry';
import { bankHeight } from './river';
import { SARAI_GATHERINGS } from './westside';

const STEP = 0.45;
/** What he gets onto with one press, m. */
const CLIMB = 1.9;

const solids = (tag: string): (readonly number[])[] => agraKit().pieces.filter((p) => p.tag === tag && p.hit !== 'none').map((p) => p.box);
const tops = (tag: string): number[] => solids(tag).map((box) => box[4]);

describe('the open grounds', () => {
  it('has heaps he can walk over, a step at a time', () => {
    const heights = [...new Set(tops('heap'))].sort((a, b) => a - b);
    expect(heights.length).toBeGreaterThan(1);
    for (const box of solids('heap')) {
      const foot = solids('heap').filter((b) => b[0] <= box[0] && b[3] >= box[3] && b[2] <= box[2] && b[5] >= box[5] && b[4] < box[4]).map((b) => b[4]);
      expect(box[4] - Math.max(0, ...foot)).toBeLessThanOrEqual(STEP);
    }
  });

  it('has piles low enough to climb', () => {
    for (const top of tops('pile')) expect(top).toBeLessThan(CLIMB);
  });

  it('marks only level ground, with flat patches', () => {
    let patches = 0;
    const wrong: string[] = [];
    const batch = { add(key: MaterialKey, shape: BufferGeometry, { elements: e }: Matrix4): void {
      if (key !== 'dust') return;
      patches++;
      if (shape.attributes.position.count !== 4 || e[13] > 0.05 || Math.abs(bankHeight(e[12], e[14])) > 0.05) wrong.push(`${e[12].toFixed(1)}, ${e[14].toFixed(1)}`);
    } };
    agraKit().draw(batch as unknown as Batcher);
    expect(wrong).toEqual([]);
    expect(patches).toBeGreaterThan(300);
    // Each is drawn blended over the ground, so they are not free.
    expect(patches).toBeLessThan(7000);
  });

  it('has no more people than before the heaps were laid out', () => {
    const count = (list: readonly { count: number }[]): number => list.reduce((sum, g) => sum + g.count, 0);
    expect(count(NAKHAS_LIFE.gatherings)).toBeLessThanOrEqual(46);
    expect(count(SARAI_GATHERINGS)).toBeLessThanOrEqual(13);
  });
});
