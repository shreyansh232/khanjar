import { describe, expect, it } from 'vitest';
import { HoldToRestart } from './restartHold';

const step = 1 / 60;

/** Frames of a key held (or not) for `seconds`; how many restarts came of it. */
function hold(bar: HoldToRestart, seconds: number, down = true, live = true): number {
  let fired = 0;
  for (let t = 0; t < seconds; t += step) fired += Number(bar.update(step, down, live));
  return fired;
}

describe('HoldToRestart', () => {
  it('ignores a tap and restarts once on a long hold', () => {
    const bar = new HoldToRestart(false);
    expect(hold(bar, 0.3)).toBe(0);
    expect(hold(bar, 0.2, false)).toBe(0);
    expect(hold(bar, 0.6)).toBe(0);
    expect(hold(bar, 3)).toBe(1);
  });

  it('counts again after the key has come up', () => {
    const bar = new HoldToRestart(false);
    expect(hold(bar, 1)).toBe(1);
    hold(bar, 0.1, false);
    expect(hold(bar, 1)).toBe(1);
  });

  it('does not count a press carried over from an end page', () => {
    const bar = new HoldToRestart(false);
    hold(bar, 0.1, true, false);
    expect(hold(bar, 2)).toBe(0);
  });
});
