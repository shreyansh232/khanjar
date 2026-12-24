import { describe, expect, it } from 'vitest';
import { AttackChain } from './chain';
import { COMBO } from './tuning';

const STEPS = [0.4, 0.4, 0.6];

function tickFor(chain: AttackChain, seconds: number, dt = 0.02): number[] {
  const started: number[] = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const step = chain.tick(dt, STEPS);
    if (step) started.push(step);
  }
  return started;
}

describe('AttackChain', () => {
  it('starts at step 1', () => {
    const chain = new AttackChain();
    expect(chain.press(STEPS)).toBe(1);
    expect(chain.attacking).toBe(true);
  });

  it('remembers a press for the next step, however early in this one it comes', () => {
    for (const into of [0, 0.1, 0.3]) {
      const chain = new AttackChain();
      chain.press(STEPS);
      tickFor(chain, into);
      expect(chain.press(STEPS)).toBe(0);
      expect(tickFor(chain, 0.4)).toEqual([2]);
    }
  });

  it('forgets a press once it is older than a player still means it', () => {
    const chain = new AttackChain();
    const long = [COMBO.remembers + 0.2];
    chain.press(long);
    chain.press(long);
    expect(tickFor(chain, 1)).toEqual([]);
  });

  it('remembers one press only: a mashed key does not run up strikes to come', () => {
    const chain = new AttackChain();
    chain.press(STEPS);
    for (let i = 0; i < 5; i++) {
      tickFor(chain, 0.04);
      chain.press(STEPS);
    }
    expect(tickFor(chain, 2)).toEqual([2]);
  });

  it('links a press just after a step into the next', () => {
    const chain = new AttackChain();
    chain.press(STEPS);
    tickFor(chain, 0.42);
    expect(chain.press(STEPS)).toBe(2);
    tickFor(chain, 0.42);
    expect(chain.press(STEPS)).toBe(3);
  });

  it('wraps after the third step and restarts after a pause', () => {
    const chain = new AttackChain();
    for (const expected of [1, 2, 3]) {
      expect(chain.press(STEPS)).toBe(expected);
      tickFor(chain, 0.62);
    }
    expect(chain.press(STEPS)).toBe(1);
    tickFor(chain, 0.42 + COMBO.linkWindow + 0.1);
    expect(chain.press(STEPS)).toBe(1);
  });

  it('break restarts the chain', () => {
    const chain = new AttackChain();
    chain.press(STEPS);
    chain.break();
    expect(chain.attacking).toBe(false);
    expect(chain.press(STEPS)).toBe(1);
  });
});
