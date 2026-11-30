import { describe, expect, it } from 'vitest';
import { RANGED } from '../combat/tuning';
import { BowMachine, type BowEvent, Volley } from './bowman';

const { archer } = RANGED;

/** Steps in 50 ms ticks for `seconds`, collecting every event. */
function run(m: BowMachine, seconds: number, wants: boolean | ((t: number) => boolean) = true): BowEvent[] {
  const out: BowEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    const e = m.step(0.05, typeof wants === 'function' ? wants(t) : wants);
    if (e) out.push(e);
  }
  return out;
}

describe('BowMachine', () => {
  it('draws for the telegraph time, then looses once', () => {
    const m = new BowMachine(new Volley(), 1);
    const events = run(m, archer.draw + 0.2);
    expect(events).toEqual(['start', 'full', 'loose']);
  });

  it('waits out the cooldown before the next draw', () => {
    const m = new BowMachine(new Volley(), 1);
    run(m, archer.draw + 0.1);
    expect(run(m, archer.cooldown - 0.3)).toEqual([]);
    expect(run(m, 0.6)).toContain('start');
  });

  it('does not draw without a target', () => {
    const m = new BowMachine(new Volley(), 1);
    expect(run(m, 3, false)).toEqual([]);
    expect(m.busy).toBe(false);
  });

  it('forgives a brief loss of sight but aborts a long one', () => {
    const brief = new BowMachine(new Volley(), 1);
    expect(run(brief, 1.3, (t) => !(t > 0.3 && t < 0.5))).toEqual(['start', 'full', 'loose']);
    const long = new BowMachine(new Volley(), 2);
    expect(run(long, 1.5, (t) => t < 0.3)).toEqual(['start', 'abort']);
    expect(long.busy).toBe(false);
  });

  it('draws again after an abort once the pause is over', () => {
    const m = new BowMachine(new Volley(), 1);
    run(m, 1.5, (t) => t < 0.3);
    expect(run(m, 1)).toContain('start');
  });

  it('caps how many archers draw at once and frees the slot after the loose', () => {
    const volley = new Volley(2);
    const [a, b, c] = [1, 2, 3].map((id) => new BowMachine(volley, id));
    a.step(0.05, true);
    b.step(0.05, true);
    expect(c.step(0.05, true)).toBeNull();
    expect(c.busy).toBe(false);
    run(a, archer.draw + 0.1);
    expect(volley.count).toBe(1);
    expect(c.step(0.05, true)).toBe('start');
  });

  it('reset gives the slot back', () => {
    const volley = new Volley(1);
    const a = new BowMachine(volley, 1);
    a.step(0.05, true);
    a.reset();
    expect(volley.count).toBe(0);
    expect(new BowMachine(volley, 2).step(0.05, true)).toBe('start');
  });
});
