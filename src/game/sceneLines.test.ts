import { describe, expect, it } from 'vitest';
import { lineAt, timed } from './sceneLines';

const LINES = timed(1, [
  { who: 'a', text: 'No.' },
  { who: 'a', text: 'Not while I stand at this door and you stand before it.' },
  { who: 'b', text: 'Then move.' },
  { who: 'a', text: 'Yes.', pause: 1.5 },
]);

describe('the lines of a scene', () => {
  it('are each up long enough to read, the shortest never under 1.6 s', () => {
    const [short, long] = LINES;
    expect(short.until - short.at).toBeCloseTo(1.6);
    expect(long.until - long.at).toBeCloseTo(0.8 + 0.055 * long.text.length);
  });

  it('follow with a breath between voices and the story’s own silences', () => {
    const gaps = LINES.slice(1).map((l, i) => l.at - LINES[i].until);
    expect(gaps.map((g) => +g.toFixed(2))).toEqual([0.2, 0.3, 1.5]);
    expect(LINES[0].at).toBe(1);
  });

  it('are found by the moment, and none in a silence', () => {
    expect(lineAt(LINES, LINES[2].at)?.text).toBe('Then move.');
    expect(lineAt(LINES, LINES[3].at - 0.5)).toBeNull();
  });
});
