import { describe, expect, it } from 'vitest';
import { readingSeconds } from '../core/reading';
import { Speech } from './speech';

const STEP = 0.05;
/** When each line begins, and when the last is gone, s. */
function timeline(speech: Speech): { begins: number[]; ends: number } {
  const begins: number[] = [];
  let t = 0;
  while (speech.busy && t < 60) {
    t += STEP;
    if (speech.update(STEP) !== null) begins.push(t);
  }
  return { begins, ends: t };
}

describe('time on screen', () => {
  it('goes by length, never under 1.6 s', () => {
    expect(readingSeconds('Marble.')).toBe(1.6);
    expect(readingSeconds('Forty carts of marble. And one cart of war.')).toBeCloseTo(0.8 + 0.055 * 43);
  });
});

describe('lines said in turn', () => {
  it('follow each other after a breath, or after the silence written', () => {
    const speech = new Speech();
    speech.say([{ who: 'A', text: 'One.' }, { who: 'B', text: 'Two.' }, { who: 'B', text: 'Three.', after: 1.5 }]);
    const { begins, ends } = timeline(speech);
    expect(begins[1] - begins[0]).toBeCloseTo(1.6 + 0.3, 0);
    expect(begins[2] - begins[1]).toBeCloseTo(1.6 + 1.5, 0);
    expect(ends - begins[2]).toBeCloseTo(1.6, 0);
  });

  it('leave the caption empty during a silence', () => {
    const speech = new Speech();
    speech.say([{ who: 'A', text: 'One.', after: 1 }]);
    expect(speech.update(0.5)).toBeNull();
    expect(speech.saying).toBeNull();
    expect(speech.busy).toBe(true);
    expect(speech.update(0.6)).toBe(0);
    expect(speech.saying?.text).toBe('One.');
  });

  it('stop at once when hushed', () => {
    const speech = new Speech();
    speech.say([{ who: 'A', text: 'One.' }]);
    speech.update(0.1);
    speech.hush();
    expect(speech.saying).toBeNull();
    expect(speech.busy).toBe(false);
  });
});
