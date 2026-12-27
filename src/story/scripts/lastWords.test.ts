import { describe, expect, it } from 'vitest';
import { readingSeconds } from '../../core/reading';
import { FADE, lastWords } from './lastWords';

describe.each([['seen', false], ['unseen', true]])('Mukund’s last words, %s', (_, unseen) => {
  const shots = lastWords(unseen);

  it('has both men in the first and the last of it, and between them whoever speaks', () => {
    expect(shots[0].on).toBe('both');
    expect(shots[shots.length - 1].on).toBe('both');
    for (const shot of shots.slice(1, -1)) expect(shot.on).toBe(shot.who);
  });

  it('keeps every line up long enough to read', () => {
    for (const { text, at, until } of shots) expect(until - at).toBeCloseTo(readingSeconds(text));
  });

  it('is silent for a second before the dark takes it', () => {
    const { until, duration } = shots[shots.length - 1];
    expect(duration - FADE - until).toBeCloseTo(1);
  });
});
