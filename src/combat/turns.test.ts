import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../ai/geometry';
import { AttackTurns, spreadBearings, type Contender } from './turns';
import { ENEMY } from './tuning';

const c = (id: number, distance: number, doing: Contender['doing'] = 'closing', ready = doing === 'closing'): Contender => ({ id, distance, ready, doing });

describe('AttackTurns', () => {
  it('gives the turn to the nearest ready fighter, one at a time', () => {
    const turns = new AttackTurns(() => 0);
    expect(turns.update(0.1, [c(1, 4), c(2, 2.5), c(3, 1, 'nothing')])).toBe(2);
    expect(turns.update(0.1, [c(1, 4), c(2, 2.5, 'striking')])).toBe(2);
  });

  it('waits a gap after an attack, then passes the turn to someone else', () => {
    const turns = new AttackTurns(() => 0);
    turns.update(0.1, [c(1, 3), c(2, 2)]);
    turns.update(0.1, [c(1, 3), c(2, 2, 'striking')]);
    expect(turns.update(0.01, [c(1, 3), c(2, 2, 'recovering')])).toBeNull();
    expect(turns.update(ENEMY.attackGap[0], [c(1, 3), c(2, 2, 'recovering')])).toBe(1);
  });

  it('is over after one blow, even if he could strike again on the same frame', () => {
    const turns = new AttackTurns(() => 0);
    turns.update(0.1, [c(1, 3), c(2, 2)]);
    turns.update(0.1, [c(1, 3), c(2, 2, 'striking')]);
    expect(turns.update(0.01, [c(1, 3), c(2, 2)])).toBeNull();
  });

  it('lets nobody wait for ever, however much nearer the other two are', () => {
    const turns = new AttackTurns(() => 0.5);
    const men = [1.8, 2, 3.2];
    const waited = [0, 0, 0];
    for (let t = 0; t < 30; t += 0.1) {
      const { holder } = turns;
      // Whoever has the turn strikes for half a second of every second.
      turns.update(0.1, men.map((distance, id) => c(id, distance, id === holder && t % 1 > 0.5 ? 'striking' : 'closing')));
      waited.forEach((_, id) => { waited[id] = id === turns.holder ? 0 : waited[id] + 0.1; });
      expect(Math.max(...waited)).toBeLessThan(6);
    }
  });

  it('lets a lone fighter attack again', () => {
    const turns = new AttackTurns(() => 0);
    for (const doing of ['closing', 'striking', 'recovering', 'closing', 'striking'] as const) {
      expect(turns.update(0.1, [c(1, 3, doing)])).toBe(1);
    }
  });

  it('passes the turn on from a fighter who never gets close', () => {
    const turns = new AttackTurns(() => 0);
    const holders = new Set<number | null>();
    for (let t = 0; t < 5; t += 0.1) holders.add(turns.update(0.1, [c(1, 3), c(2, 9)]));
    expect([...holders]).toEqual([1, null, 2]);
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
