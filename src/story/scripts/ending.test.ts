import { describe, expect, it } from 'vitest';
import type { Shot } from '../types';
import { ending, rumour } from './ending';
import type { StoryRefs } from './refs';

const shots = (ledger: boolean): Shot[] =>
  ending({ ledger, rumour: 'drum', restorePlayer: () => undefined } as unknown as StoryRefs).shots.map((s) => (typeof s === 'function' ? s() : s));
const said = (ledger: boolean): string => shots(ledger).flatMap((s) => s.lines ?? []).map((l) => `${l.speaker}: ${l.text}`).join(' | ');

describe('ending', () => {
  it('has Arman read the seal off the pages himself only when he took the book', () => {
    expect(shots(true).some((s) => s.sheets)).toBe(true);
    expect(shots(false).some((s) => s.sheets)).toBe(false);
    expect(said(true)).toMatch(/Arman: I read it/);
    expect(said(false)).toMatch(/Dayaram: Your father’s seal/);
  });

  it('comes to what his father asked either way', () => {
    for (const ledger of [true, false]) expect(said(ledger)).toMatch(/He asked me too/);
  });

  it('leaves the seal off the month he died', () => {
    const sheets = shots(true).flatMap((s) => s.sheets ?? []);
    expect(sheets.map((s) => s.sealed !== undefined)).toEqual([true, true, false]);
  });

  it('leaves every line on screen long enough to read', () => {
    for (const ledger of [true, false]) {
      for (const { lines = [], duration } of shots(ledger)) {
        lines.forEach((line, i) => expect((lines[i + 1]?.at ?? duration) - line.at, line.text).toBeGreaterThan(0.6 + line.text.length / 24));
      }
    }
  });
});

describe('rumour', () => {
  it('tells the most telling thing about how it was done', () => {
    expect(rumour({ fromAbove: true, freed: true, timesSeen: 3 })).toBe('sky');
    expect(rumour({ fromAbove: false, freed: true, timesSeen: 3 })).toBe('prisoners');
    expect(rumour({ fromAbove: false, freed: false, timesSeen: 0 })).toBe('silence');
    expect(rumour({ fromAbove: false, freed: false, timesSeen: 1 })).toBe('drum');
  });
});
