import { describe, expect, it } from 'vitest';
import { canBlock, canDodge, dodgeProtects, wantsSlowMo } from './rules';
import { MOVES } from './tuning';

const idle = { mode: 'ground', blocking: false, striking: false, committed: false, bladeLanded: false };

describe('canDodge', () => {
  it('works from the ground and from a raised block', () => {
    expect(canDodge(idle)).toBe(true);
    expect(canDodge({ ...idle, mode: 'action', blocking: true })).toBe(true);
  });

  it('cancels a plain strike, before or after the blade lands', () => {
    const swing = { ...idle, mode: 'action', striking: true };
    expect(canDodge(swing)).toBe(true);
    expect(canDodge({ ...swing, bladeLanded: true })).toBe(true);
  });

  it('cannot abandon a counter or finisher until its blade has landed (it holds a victim)', () => {
    const killing = { ...idle, mode: 'action', striking: true, committed: true };
    expect(canDodge(killing)).toBe(false);
    expect(canDodge({ ...killing, bladeLanded: true })).toBe(true);
  });

  it('does not work mid-air, climbing or while flinching', () => {
    expect(canDodge({ ...idle, mode: 'air' })).toBe(false);
    expect(canDodge({ ...idle, mode: 'action' })).toBe(false);
  });
});

describe('canBlock', () => {
  it('goes up from the stance or once a strike has landed, never mid-swing or while rocked', () => {
    expect(canBlock(idle)).toBe(true);
    expect(canBlock({ ...idle, mode: 'action', striking: true, bladeLanded: true })).toBe(true);
    expect(canBlock({ ...idle, mode: 'action', striking: true })).toBe(false);
    expect(canBlock({ ...idle, mode: 'action' })).toBe(false);
  });
});

describe('dodgeProtects', () => {
  it('starts on the press frame and ends near the end of the roll', () => {
    expect(dodgeProtects(0)).toBe(true);
    expect(dodgeProtects(MOVES.dodge.invulnerableTo)).toBe(true);
    expect(dodgeProtects(MOVES.dodge.invulnerableTo + 0.01)).toBe(false);
    expect(dodgeProtects(Infinity)).toBe(false);
  });
});

describe('wantsSlowMo', () => {
  it('marks counters, finishers and the last kill of a fight', () => {
    expect(wantsSlowMo('counter', true, true)).toBe(true);
    expect(wantsSlowMo('finisher', true, true)).toBe(true);
    expect(wantsSlowMo('strike', true, false)).toBe(true);
  });

  it('never a lone stealth kill or a kill with others still fighting', () => {
    expect(wantsSlowMo('stealth', false, false)).toBe(false);
    expect(wantsSlowMo('strike', true, true)).toBe(false);
    expect(wantsSlowMo('drop', false, false)).toBe(false);
  });
});
