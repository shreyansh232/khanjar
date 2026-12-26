import { describe, expect, it } from 'vitest';
import { MARK_ID, meansMark, pickLock } from './targeting';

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

describe('meansMark', () => {
  const REACH = 3.4;
  const guardAt = (x: number, z: number, attacking = false) => ({ id: 4, x, z, attacking });
  /** The guard holds the lock unless the test says who else was meant. */
  const means = (mark: { x: number; z: number }, guard: ReturnType<typeof guardAt>, held: number | null = guard.id, aim: number | null = null) =>
    meansMark(origin, push(aim), mark, [guard], held, REACH);

  it('takes the mark ahead at 1 m over a guard beside at 2 m', () => {
    expect(means({ x: 0, z: 1 }, guardAt(2, 0))).toBe(true);
    expect(means({ x: 0, z: 1 }, guardAt(2, 0), 4, 0)).toBe(true);
  });

  it('leaves him for a guard winding up whom the player turns to face, mark behind', () => {
    const behind = { x: 0, z: -1 };
    expect(means(behind, guardAt(0, 2, true), null, 0)).toBe(false);
    expect(means(behind, guardAt(0, 2, true), MARK_ID)).toBe(false);
  });

  it('with both in one direction, takes whoever is clearly nearer', () => {
    expect(means({ x: 0, z: 1 }, guardAt(0, 2.5))).toBe(true);
    expect(means({ x: 0, z: 1.7 }, guardAt(0, 0.8))).toBe(false);
    // A near tie stays with whoever was meant.
    expect(means({ x: 0, z: 1.4 }, guardAt(0, 1.6))).toBe(false);
    expect(means({ x: 0, z: 1.4 }, guardAt(0, 1.6), MARK_ID)).toBe(true);
  });

  it('does not lose him to a guard beside who starts a swing, once he is meant', () => {
    // The view of a fight has drifted half way round to the guard, as it does by itself.
    const swing = (held: number) => meansMark(origin, push(null, 0.85), { x: 0, z: 1 }, [guardAt(1.2, 0, true)], held, REACH);
    expect(swing(MARK_ID)).toBe(true);
    expect(swing(4)).toBe(false);
    // Pushing towards the guard still means the guard.
    expect(means({ x: 0, z: 1 }, guardAt(1.2, 0, true), MARK_ID, Math.PI / 2)).toBe(false);
  });

  it('keeps him when a guard steps up to 2 m', () => {
    expect(means({ x: 0, z: 1.6 }, guardAt(0.3, 2), MARK_ID)).toBe(true);
  });
});
