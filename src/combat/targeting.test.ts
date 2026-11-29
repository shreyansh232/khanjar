import { describe, expect, it } from 'vitest';
import { pickLock } from './targeting';

const origin = { x: 0, z: 0 };
/** North (+Z, yaw 0), east-ish (-X, yaw -π/2... here +X is yaw π/2). */
const north = { id: 1, x: 0, z: 3 };
const east = { id: 2, x: 3, z: 0 };
const farNorth = { id: 3, x: 0.5, z: 8 };

describe('pickLock', () => {
  it('locks the threat in the direction the player pushes', () => {
    expect(pickLock(origin, 0, [north, east], null)).toBe(1);
    expect(pickLock(origin, Math.PI / 2, [north, east], null)).toBe(2);
  });

  it('keeps the lock without input, else picks the nearest', () => {
    expect(pickLock(origin, null, [north, east], 2)).toBe(2);
    expect(pickLock(origin, null, [farNorth, east], null)).toBe(2);
  });

  it('only flicks on a clear change of aim', () => {
    expect(pickLock(origin, 0.3, [north, { id: 4, x: 1.5, z: 3 }], 1)).toBe(1);
    expect(pickLock(origin, Math.PI / 2, [north, east], 1)).toBe(2);
  });

  it('ignores enemies out of range', () => {
    expect(pickLock(origin, 0, [{ id: 5, x: 0, z: 20 }], null)).toBeNull();
  });
});
