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

  it('ignores presses early in a step', () => {
    const chain = new AttackChain();
    chain.press(STEPS);
    expect(chain.press(STEPS)).toBe(0);
    expect(tickFor(chain, 0.5)).toEqual([]);
  });

  it('buffers a press near the end of a step into the next', () => {
    const chain = new AttackChain();
    chain.press(STEPS);
    tickFor(chain, 0.4 - COMBO.bufferWindow + 0.05);
    expect(chain.press(STEPS)).toBe(0);
    expect(tickFor(chain, 0.4)).toEqual([2]);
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
