import { describe, expect, it } from 'vitest';
import { blendCrowd, inBox, inRestricted, optionalLines, RESTRICTED_RATE, suspicionScale } from './fortRules';

const AREA = [[-100, 0, -10, -50, 20, 10]] as const;

describe('restricted area', () => {
  it('contains points inside the box at any height up to its top', () => {
    expect(inRestricted({ x: -80, y: 0, z: 0 }, AREA)).toBe(true);
    expect(inRestricted({ x: -80, y: 14, z: 0 }, AREA)).toBe(true);
    expect(inRestricted({ x: -40, y: 0, z: 0 }, AREA)).toBe(false);
    expect(inRestricted({ x: -80, y: 25, z: 0 }, AREA)).toBe(false);
  });

  it('inBox is inclusive of the edge', () => {
    expect(inBox({ x: -50, y: 0, z: 10 }, AREA[0])).toBe(true);
  });

  it('scales suspicion only inside', () => {
    expect(suspicionScale(true)).toBe(RESTRICTED_RATE);
    expect(suspicionScale(false)).toBe(1);
    expect(RESTRICTED_RATE).toBeGreaterThan(1);
  });
});

describe('blending', () => {
  it('inside the fort only porters count; outside everyone does', () => {
    expect(blendCrowd(true, ['p'], ['c1', 'c2'])).toEqual(['p']);
    expect(blendCrowd(false, ['p'], ['c1', 'c2'])).toEqual(['p', 'c1', 'c2']);
  });
});

describe('optionalLines', () => {
  it('lists finished objectives in a fixed order', () => {
    expect(optionalLines(new Set())).toEqual([]);
    expect(optionalLines(new Set(['ledger', 'key']))).toEqual(['Lifted the havildar’s key', 'Took Mukund’s ledger']);
  });
});
