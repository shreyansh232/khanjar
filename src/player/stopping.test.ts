import { describe, expect, it } from 'vitest';
import { MOVE } from './locomotion';
import { brakeFor, roomToDrop, STOP, stopLength } from './stopping';

/** A roof 6 m up that ends at z = 0. */
const roof = (_x: number, z: number): number => (z <= 0 ? 6 : 0);
const ALONG = { x: 0, z: 1 };

describe('roomToDrop', () => {
  it('finds the edge no further off than it is', () => {
    const room = roomToDrop(roof, { x: 0, y: 6, z: -1 }, ALONG, 2);
    expect(room).toBeLessThanOrEqual(1);
    expect(room).toBeGreaterThan(0.8);
  });

  it('sees no drop on flat ground, beyond its reach, or down a flight of stairs', () => {
    expect(roomToDrop(() => 0, { x: 0, y: 0, z: 0 }, ALONG, 2)).toBe(Infinity);
    expect(roomToDrop(roof, { x: 0, y: 6, z: -5 }, ALONG, 2)).toBe(Infinity);
    expect(roomToDrop((_x, z) => 6 - Math.floor(Math.max(0, z) / 0.3) * 0.3, { x: 0, y: 6, z: 0 }, ALONG, 3)).toBe(Infinity);
  });
});

describe('brakeFor', () => {
  it('brakes as usual in the open', () => {
    expect(brakeFor(MOVE.sprintSpeed, Infinity, MOVE.brake)).toBe(MOVE.brake);
    expect(brakeFor(MOVE.sprintSpeed, Infinity, STOP.fight)).toBe(STOP.fight);
  });

  it('stops short of a drop, from a sprint, wherever he lets go', () => {
    for (const room of [1.2, 0.8, 0.5]) {
      expect(stopLength(MOVE.sprintSpeed, brakeFor(MOVE.sprintSpeed, room, MOVE.brake))).toBeLessThan(room);
    }
    expect(brakeFor(MOVE.sprintSpeed, 0, MOVE.brake)).toBe(STOP.hardest);
  });
});
