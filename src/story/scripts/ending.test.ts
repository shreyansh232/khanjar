import { describe, expect, it } from 'vitest';
import { ending } from './ending';
import type { StoryRefs } from './refs';
import type { Shot } from '../types';

const refs = (ledger: boolean): StoryRefs => ({ ledger, restorePlayer: () => undefined }) as unknown as StoryRefs;
const shot = (ledger: boolean, i: number): Shot => {
  const s = ending(refs(ledger)).shots[i];
  return typeof s === 'function' ? s() : s;
};
const said = (s: Shot): string => (s.lines ?? []).map((l) => `${l.speaker}: ${l.text}`).join(' | ');

describe('ending', () => {
  it('has Arman say he read the ledger himself only when he took it', () => {
    expect(said(shot(true, 0))).toMatch(/read it myself/);
    expect(said(shot(false, 0))).not.toMatch(/read it myself/);
    expect(said(shot(false, 0))).toMatch(/seen/);
  });

  it('reads the ledger aloud as Arman with it, and as Dayaram’s report without', () => {
    expect(said(shot(true, 1))).toMatch(/^Arman:/);
    expect(said(shot(false, 1))).toMatch(/^Dayaram:/);
  });

  it('keeps the same four shots either way', () => {
    expect(ending(refs(true)).shots).toHaveLength(4);
    expect(ending(refs(false)).shots).toHaveLength(4);
  });
});
