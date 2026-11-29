import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../ai/geometry';
import { AttackTurns, spreadBearings, type Contender } from './turns';
import { ENEMY } from './tuning';

const c = (id: number, distance: number, ready = true, busy = false): Contender => ({ id, distance, ready, busy });

describe('AttackTurns', () => {
  it('gives the turn to the nearest ready fighter, one at a time', () => {
    const turns = new AttackTurns(() => 0);
    expect(turns.update(0.1, [c(1, 4), c(2, 2.5), c(3, 3, false)])).toBe(2);
    expect(turns.update(0.1, [c(1, 4), c(2, 2.5, true, true)])).toBe(2);
  });

  it('waits a gap after an attack, then passes the turn to someone else', () => {
    const turns = new AttackTurns(() => 0);
    turns.update(0.1, [c(1, 3), c(2, 2)]);
    expect(turns.update(0.1, [c(1, 3), c(2, 2)])).toBeNull();
    expect(turns.update(ENEMY.attackGap[0], [c(1, 3), c(2, 2)])).toBe(1);
  });

  it('lets a lone fighter attack again', () => {
    const turns = new AttackTurns(() => 0);
    turns.update(0.1, [c(1, 3)]);
    turns.update(0.1, [c(1, 3)]);
    expect(turns.update(ENEMY.attackGap[0], [c(1, 3)])).toBe(1);
  });

  it('times out a fighter who never gets close', () => {
    const turns = new AttackTurns(() => 0);
    turns.update(0.1, [c(1, 3)]);
    for (let t = 0; t < 3.2; t += 0.1) turns.update(0.1, [c(1, 3, true, true)]);
    expect(turns.approachTimedOut()).toBe(true);
  });
});

describe('spreadBearings', () => {
  it('pushes crowded fighters apart and leaves spread ones alone', () => {
    const spread = spreadBearings([0, 0.1, 0.2]);
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) expect(Math.abs(wrapAngle(spread[j] - spread[i]))).toBeGreaterThan(0.9);
    }
    expect(spreadBearings([0, 2, -2])).toEqual([0, 2, -2]);
  });
});
