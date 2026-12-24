import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { Shot } from '../types';
import { deedsOf, rumour, type Deeds } from './deeds';
import { ending } from './ending';
import type { StoryRefs } from './refs';

const plain: Deeds = { fromAbove: false, wayIn: 'gate', pigeon: false, keyLifted: false, backDoor: false, freed: false, book: false, sacks: false, page: false, bystanders: 0, timesSeen: 1 };
const shots = (deeds: Partial<Deeds>): Shot[] =>
  ending({ deeds: { ...plain, ...deeds }, scene: new Object3D(), restorePlayer: () => undefined } as unknown as StoryRefs).shots.map((s) => (typeof s === 'function' ? s() : s));
const said = (deeds: Partial<Deeds>): string => shots(deeds).flatMap((s) => s.lines ?? []).map((l) => `${l.speaker}: ${l.text}`).join(' | ');
const EVERYTHING: Partial<Deeds>[] = [
  {}, { book: true }, { pigeon: true, wayIn: 'drain' }, { freed: true, bystanders: 2 }, { fromAbove: true, pigeon: true, book: true, freed: true },
  { keyLifted: true }, { backDoor: true }, { timesSeen: 0 }, { pigeon: true, wayIn: 'postern', keyLifted: true },
  { sacks: true }, { sacks: true, freed: true }, { page: true }, { page: true, book: true },
];

describe('ending', () => {
  it('has Arman read the seal off the pages himself only when he took the book', () => {
    expect(shots({ book: true }).some((s) => s.sheets)).toBe(true);
    expect(shots({}).some((s) => s.sheets)).toBe(false);
    expect(said({ book: true })).toMatch(/Arman: I read it/);
    expect(said({})).toMatch(/Dayaram: Your father’s seal/);
  });

  it('comes to what his father asked either way', () => {
    for (const deeds of EVERYTHING) expect(said(deeds)).toMatch(/He asked me too/);
  });

  it('leaves the seal off the month he died', () => {
    const sheets = shots({ book: true }).flatMap((s) => s.sheets ?? []);
    expect(sheets.map((s) => s.sealed !== undefined)).toEqual([true, true, false]);
  });

  it('brings the mason on only if the cells were opened, and sends the mason away before the seal is spoken of', () => {
    expect(said({})).not.toMatch(/The mason/);
    const talk = said({ freed: true });
    expect(talk).toMatch(/The mason: Saltpetre/);
    expect(talk.lastIndexOf('The mason')).toBeLessThan(talk.indexOf('The book'));
  });

  it('has Arman know what was under the marble only if he has looked', () => {
    expect(said({})).not.toMatch(/altpetre/);
    expect(said({ sacks: true })).toMatch(/Arman: There is saltpetre.*Dayaram: Then somebody has already chosen a son/);
    expect(said({ freed: true })).toMatch(/Arman: What was it/);
    expect(said({ freed: true, sacks: true })).toMatch(/Arman: Saltpetre. I saw it/);
  });

  it('gives the clerk’s page its worth, but not that of the book', () => {
    expect(said({ page: true })).toMatch(/His clerk wrote me one page.*Your father’s seal.*Now I want the book/);
    expect(said({ page: true, book: true })).toMatch(/I read it.*His clerk will swear to it/);
    expect(said({ book: true })).not.toMatch(/clerk/);
  });

  it('asks after the others only if others died', () => {
    expect(said({ bystanders: 1 })).toMatch(/Who sent you their names/);
    expect(said({})).not.toMatch(/Who sent you their names/);
  });

  it('has the bird home, and up again at the end, only if she was sent', () => {
    expect(said({ pigeon: true, wayIn: 'drain' })).toMatch(/She did not have to crawl/);
    expect(said({})).not.toMatch(/The bird/);
    expect(shots({ pigeon: true }).at(-1)!.each).toBeTypeOf('function');
    expect(shots({}).at(-1)!.each).toBeUndefined();
  });

  it('leaves every line on screen long enough to read', () => {
    for (const deeds of EVERYTHING) {
      for (const { lines = [], duration } of shots(deeds)) {
        lines.forEach((line, i) => expect((lines[i + 1]?.at ?? duration) - line.at, line.text).toBeGreaterThan(0.6 + line.text.length / 24));
      }
    }
  });
});

describe('what is said of the evening', () => {
  it('is the most telling thing about how it was done', () => {
    const seen = { timesSeen: 3 };
    expect(rumour({ ...plain, ...seen, fromAbove: true, keyLifted: true })).toBe('sky');
    expect(rumour({ ...plain, ...seen, keyLifted: true, backDoor: true })).toBe('key');
    expect(rumour({ ...plain, ...seen, backDoor: true })).toBe('backDoor');
    expect(rumour({ ...plain, timesSeen: 0 })).toBe('silence');
    expect(rumour({ ...plain, ...seen })).toBe('drum');
  });

  it('comes from what the mission kept count of', () => {
    const kept = { overlooked: true, deeds: new Set(['cells', 'ledger'] as const), record: { wayIn: 'wall' as const, bystanders: 1, seen: 0 } };
    expect(deedsOf(kept, false)).toEqual({ ...plain, wayIn: 'wall', pigeon: true, freed: true, book: true, bystanders: 1, timesSeen: 0 });
  });
});
