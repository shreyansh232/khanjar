import { describe, expect, it } from 'vitest';
import { pickLock } from './targeting';

const origin = { x: 0, z: 0 };
/** North (+Z, yaw 0), east-ish (-X, yaw -π/2... here +X is yaw π/2). */
const north = { id: 1, x: 0, z: 3 };
const east = { id: 2, x: 3, z: 0 };
const farNorth = { id: 3, x: 0.5, z: 8 };

/** The player pushes toward `aim` (null: hands off the stick) while the camera looks along `view`. */
const push = (aim: number | null, view = 0) => ({ aim, view });

describe('pickLock', () => {
  it('locks the threat in the direction the player pushes', () => {
    expect(pickLock(origin, push(0), [north, east], null)).toBe(1);
    expect(pickLock(origin, push(Math.PI / 2), [north, east], null)).toBe(2);
  });

  it('without input keeps a lock that is still a fair choice, else takes the nearest', () => {
    expect(pickLock(origin, push(null, 0.8), [north, east], 2)).toBe(2);
    expect(pickLock(origin, push(null), [farNorth, east], null)).toBe(2);
  });

  it('without input lets go of a man far to the side once another stands right in front', () => {
    const farLeft = { id: 6, x: -3.4, z: 1.5 };
    const inFront = { id: 7, x: 0.2, z: 1.4 };
    expect(pickLock(origin, push(null), [farLeft, inFront], 6)).toBe(7);
  });

  it('turns to the man winding up when the choice is close', () => {
    expect(pickLock(origin, push(null, Math.PI / 4), [north, { ...east, attacking: true }], null)).toBe(2);
  });

  it('only flicks on a clear change of aim', () => {
    expect(pickLock(origin, push(0.2), [north, { id: 4, x: 1.5, z: 2.8 }], 1)).toBe(1);
    expect(pickLock(origin, push(Math.PI / 2), [north, east], 1)).toBe(2);
  });

  it('ignores enemies out of range', () => {
    expect(pickLock(origin, push(0), [{ id: 5, x: 0, z: 20 }], null)).toBeNull();
  });
});
