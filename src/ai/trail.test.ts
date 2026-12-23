import { describe, expect, it } from 'vitest';
import { huntTrail, type Seen, spottedReason } from './trail';

const calm: Seen = { mode: 'ground', gait: 'walk', onRoof: false, restricted: false };

describe('spottedReason', () => {
  it('names the most glaring thing he was doing', () => {
    expect(spottedReason(calm)).toBe('seen');
    expect(spottedReason({ ...calm, gait: 'run' })).toBe('running');
    expect(spottedReason({ ...calm, gait: 'run', restricted: true })).toBe('trespassing');
    expect(spottedReason({ ...calm, onRoof: true, restricted: true })).toBe('roof');
    expect(spottedReason({ ...calm, mode: 'climb', onRoof: true })).toBe('climbing');
  });
});

describe('huntTrail', () => {
  const trail = (x: number, age: number, sighted = false) => ({ at: { x, z: 0 }, age, sighted });

  it('is the freshest word of him among the hunters', () => {
    expect(huntTrail([null, trail(1, 6), trail(2, 2), trail(3, 9)])).toEqual({ x: 2, z: 0 });
  });

  it('is nothing while anyone sees him, or nobody hunts', () => {
    expect(huntTrail([trail(1, 6), trail(2, 0, true)])).toBeNull();
    expect(huntTrail([null, null])).toBeNull();
  });
});
