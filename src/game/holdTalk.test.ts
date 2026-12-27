import { describe, expect, it } from 'vitest';
import { HOLD_TALK, hurried, lengthOf, MOMENTS, saidAt, startOf, STRUCK_TALK } from './holdTalk';
import { readingSeconds } from '../core/reading';

describe('the talk in the hold', () => {
  it('goes line by line, with a silence between speakers', () => {
    expect(saidAt(0)).toBeNull();
    expect(saidAt(startOf(0))?.text).toBe('Rai Mukund. Do you know my face?');
    expect(saidAt(startOf(1) - 0.1)).toBeNull();
    expect(saidAt(startOf(1))?.who).toBe('The man');
    expect(saidAt(lengthOf(HOLD_TALK))).toBeNull();
  });

  it('keeps every line up long enough to read', () => {
    for (const { text, seconds } of [...HOLD_TALK, ...STRUCK_TALK]) expect(seconds).toBe(readingSeconds(text));
  });

  it('shows the hands as he names them, then Arman seeing them, then the blade coming down, then the letting go', () => {
    const { hands, looks, looksAway, eases, letsGo } = MOMENTS;
    expect(saidAt(hands)?.text).toContain('Look at my hands');
    expect(saidAt(looks + 0.5)).toBeNull();
    expect(looksAway).toBeGreaterThan(looks + 1);
    expect([hands, looks, looksAway, eases, letsGo]).toEqual([hands, looks, looksAway, eases, letsGo].slice().sort((a, b) => a - b));
    expect(saidAt(eases)?.text).toContain('four daughters');
    expect(saidAt(letsGo)?.text).toBe('Then go home to them.');
  });

  it('can be hurried, line by line, to the letting go and no further', () => {
    expect(hurried(startOf(0))).toBe(startOf(1));
    expect(hurried(startOf(1) - 0.1)).toBe(startOf(1));
    expect(hurried(startOf(1) + 1)).toBe(startOf(2));
    expect(hurried(startOf(7) + 1)).toBe(MOMENTS.letsGo);
    expect(hurried(MOMENTS.letsGo)).toBe(MOMENTS.letsGo);
  });
});
