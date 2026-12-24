import { describe, expect, it } from 'vitest';
import { advance, blackness, lineAt, SKIP_HOLD_SECONDS, SkipHold, type Line } from './timeline';

const DURATIONS = [2, 3, 1];
const durationOf = (i: number): number => DURATIONS[i];

describe('advance', () => {
  it('moves within a shot', () => {
    expect(advance({ shot: 0, local: 0 }, 0.5, 3, durationOf)).toEqual({ shot: 0, local: 0.5 });
  });

  it('carries leftover time into the next shot', () => {
    expect(advance({ shot: 0, local: 1.5 }, 1, 3, durationOf)).toEqual({ shot: 1, local: 0.5 });
  });

  it('can cross several short shots in one long frame', () => {
    expect(advance({ shot: 0, local: 1.9 }, 3.2, 3, durationOf)?.shot).toBe(2);
  });

  it('ends after the last shot', () => {
    expect(advance({ shot: 2, local: 0.9 }, 0.2, 3, durationOf)).toBeNull();
  });
});

describe('lineAt', () => {
  const lines: Line[] = [
    { at: 0.5, speaker: 'A', text: 'first' },
    { at: 2, speaker: 'B', text: 'second' },
  ];

  it('shows nothing before the first line', () => {
    expect(lineAt(lines, 0.2)).toBeNull();
  });

  it('shows the latest line that has started', () => {
    expect(lineAt(lines, 1)?.text).toBe('first');
    expect(lineAt(lines, 2.5)?.text).toBe('second');
  });

  it('does not depend on the order lines are written in', () => {
    expect(lineAt([...lines].reverse(), 2.5)?.text).toBe('second');
  });
});

describe('blackness', () => {
  it('fades in from black and out to black', () => {
    expect(blackness(0, 4, 1, 1)).toBe(1);
    expect(blackness(0.5, 4, 1, 1)).toBeCloseTo(0.5);
    expect(blackness(2, 4, 1, 1)).toBe(0);
    expect(blackness(3.5, 4, 1, 1)).toBeCloseTo(0.5);
    expect(blackness(4, 4, 1, 1)).toBe(1);
  });

  it('is clear without fades', () => {
    expect(blackness(0, 4)).toBe(0);
    expect(blackness(4, 4)).toBe(0);
  });
});

describe('SkipHold', () => {
  it('skips only after the button is held long enough', () => {
    const skip = new SkipHold();
    expect(skip.update(SKIP_HOLD_SECONDS / 2, true)).toBe(false);
    expect(skip.progress).toBeCloseTo(0.5);
    expect(skip.update(SKIP_HOLD_SECONDS / 2 + 0.01, true)).toBe(true);
  });

  it('a tap shows the hint but does not skip', () => {
    const skip = new SkipHold();
    expect(skip.update(1 / 60, true)).toBe(false);
    for (let i = 0; i < 30; i++) expect(skip.update(1 / 60, false)).toBe(false);
    expect(skip.hintVisible).toBe(true);
    expect(skip.progress).toBe(0);
  });

  it('letting go drains the ring', () => {
    const skip = new SkipHold();
    skip.update(0.4, true);
    skip.update(0.1, false);
    expect(skip.progress).toBeLessThan(0.4 / SKIP_HOLD_SECONDS);
  });

  it('the hint fades after a while, and a press of anything else brings it back', () => {
    const skip = new SkipHold();
    skip.update(0.1, true);
    for (let i = 0; i < 4; i++) skip.update(1, false);
    expect(skip.hintVisible).toBe(false);
    skip.remind();
    expect(skip.hintVisible).toBe(true);
    expect(skip.progress).toBe(0);
  });

  it('a new scene opens with an empty ring and the hint up for a few seconds', () => {
    const skip = new SkipHold();
    skip.update(0.3, true);
    skip.reset();
    expect([skip.progress, skip.hintVisible]).toEqual([0, true]);
    for (let i = 0; i < 6; i++) skip.update(1, false);
    expect(skip.hintVisible).toBe(false);
  });
});
