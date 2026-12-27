import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { readingSeconds } from '../../core/reading';
import type { Shot } from '../types';
import { deedsOf, rumour, type Deeds } from './deeds';
import { ending } from './ending';
import type { StoryRefs } from './refs';
import { SPEAKER } from './shared';

const plain: Deeds = {
  fromAbove: false, wayIn: 'gate', pigeon: false, keyLifted: false, backDoor: false, freed: false, book: false, sacks: false, page: false,
  bystanders: 0, timesSeen: 1, pass: false, letter: false, nathuDead: false, nathuMet: false,
};
const shots = (deeds: Partial<Deeds>): Shot[] =>
  ending({ deeds: { ...plain, ...deeds }, scene: new Object3D(), restorePlayer: () => undefined } as unknown as StoryRefs).shots.map((s) => (typeof s === 'function' ? s() : s));
const said = (deeds: Partial<Deeds>): string => shots(deeds).flatMap((s) => s.lines ?? []).map((l) => `${l.speaker}: ${l.text}`).join(' | ');
const EVERYTHING: Partial<Deeds>[] = [
  {}, { book: true }, { pigeon: true, wayIn: 'drain' }, { freed: true, bystanders: 2 }, { fromAbove: true, pigeon: true, book: true, freed: true },
  { keyLifted: true }, { backDoor: true }, { timesSeen: 0 }, { pigeon: true, wayIn: 'postern', keyLifted: true },
  { sacks: true }, { sacks: true, freed: true }, { page: true }, { page: true, book: true },
  { nathuMet: true }, { nathuMet: true, nathuDead: true, bystanders: 2 }, { pass: true, letter: true },
];
describe('ending', () => {
  it('has Arman read the seal off the pages himself only when he took the book', () => {
    expect(shots({ book: true }).some((s) => s.sheets)).toBe(true);
    expect(shots({}).some((s) => s.sheets)).toBe(false);
    expect(said({ book: true })).toMatch(/Arman: I read it on the road.*Arman: He was one of them/);
    expect(said({})).toMatch(/Dayaram: Your father’s seal.*Dayaram: No, Arman/);
  });

  it('comes to what his father asked, and what Arman last said to him, either way', () => {
    for (const deeds of EVERYTHING) expect(said(deeds)).toMatch(/He asked me too.*Was that the last thing.*right behind me/);
  });

  it('is silent for a second after that', () => {
    for (const deeds of EVERYTHING) {
      const { lines, duration } = shots(deeds).find((s) => s.lines?.some((l) => l.text.includes('right behind me')))!;
      expect(duration - lines!.at(-1)!.until!).toBeGreaterThanOrEqual(1);
    }
  });

  it('leaves the seal off the month he died', () => {
    const sheets = shots({ book: true }).flatMap((s) => s.sheets ?? []);
    expect(sheets.map((s) => s.sealed !== undefined)).toEqual([true, true, false]);
  });

  it('asks after the man at the desk only if he was met', () => {
    expect(said({})).not.toMatch(/Nathu|four daughters/);
    expect(said({ nathuMet: true })).toMatch(/man downstairs with four daughters.*Arman: I did/);
    expect(said({ nathuMet: true, nathuDead: true })).toMatch(/was called Nathu.*wearing Mukund’s coat.*enough for you/);
  });

  it('speaks of one thing only, the first of the man, the gate and the letter', () => {
    const all = said({ nathuMet: true, pass: true, letter: true });
    expect(all).toMatch(/four daughters/);
    expect(all).not.toMatch(/front gate|runner carried/);
    const unmet = said({ pass: true, letter: true });
    expect(unmet).toMatch(/front gate/);
    expect(unmet).not.toMatch(/runner carried/);
    expect(said({ letter: true })).toMatch(/I know this hand/);
  });

  it('brings the mason on only if the cells were opened, and sends the mason away before the seal is spoken of', () => {
    expect(said({})).not.toMatch(/The mason/);
    const talk = said({ freed: true });
    expect(talk).toMatch(/The mason: Saltpetre/);
    expect(talk.lastIndexOf('The mason')).toBeLessThan(talk.indexOf('the book?'));
  });

  it('has Arman know what was under the marble only if he has looked', () => {
    expect(said({})).not.toMatch(/altpetre/);
    expect(said({ sacks: true })).toMatch(/Arman: There was saltpetre.*selling his funeral/);
    expect(said({ freed: true })).toMatch(/Arman: And what was it/);
    expect(said({ freed: true, sacks: true })).toMatch(/Arman: Saltpetre. I saw it/);
  });

  it('gives the clerk’s page its worth, but not that of the book', () => {
    expect(said({ page: true })).toMatch(/clerk wrote me one page.*Your father’s seal.*Take that book/);
    expect(said({ page: true, book: true })).toMatch(/I read it.*there is a witness/);
    expect(said({ book: true })).not.toMatch(/clerk|witness/);
  });

  it('asks after the others only if somebody died, and never on top of Nathu', () => {
    const asks = /Did you learn their names/;
    expect(said({ bystanders: 1 })).toMatch(asks);
    expect(said({ bystanders: 1, nathuMet: true })).toMatch(asks);
    expect(said({})).not.toMatch(asks);
    expect(said({ bystanders: 2, nathuMet: true, nathuDead: true })).not.toMatch(asks);
  });

  it('leaves the words about the bird out, but not the bird, when the mason or the sacks are to come', () => {
    for (const deeds of [{ freed: true }, { sacks: true }]) {
      expect(said({ pigeon: true, ...deeds })).not.toMatch(/The bird|She did not/);
      expect(shots({ pigeon: true, ...deeds }).at(-1)!.each).toBeTypeOf('function');
    }
  });

  it('leaves no more than a third of a second of air at a cut between faces', () => {
    for (const deeds of EVERYTHING) {
      for (const { focus, lines, duration } of shots(deeds)) {
        if (focus && lines?.length) expect(lines[0].at + duration - lines.at(-1)!.until!).toBeCloseTo(0.35);
      }
    }
  });

  it('has the bird home, and up again at the end, only if she was sent', () => {
    expect(said({ pigeon: true, wayIn: 'drain' })).toMatch(/She did not have to crawl/);
    expect(said({})).not.toMatch(/The bird/);
    expect(shots({ pigeon: true }).at(-1)!.each).toBeTypeOf('function');
    expect(shots({}).at(-1)!.each).toBeUndefined();
  });

  it('keeps every line up long enough to read', () => {
    for (const deeds of EVERYTHING) {
      for (const { lines = [], duration } of shots(deeds)) {
        for (const { at, until, text } of lines) {
          expect(until! - at, text).toBeCloseTo(readingSeconds(text));
          expect(until!, text).toBeLessThanOrEqual(duration);
        }
      }
    }
  });

  it('gives whoever speaks the picture, and both of them the first and the last', () => {
    for (const deeds of EVERYTHING) {
      const all = shots(deeds);
      for (const { focus, lines = [] } of all) {
        if (!focus) continue;
        for (const line of lines) expect(line.speaker).toBe(SPEAKER[focus as keyof typeof SPEAKER]);
      }
      expect([all[0].focus, all.at(-1)!.focus]).toEqual([undefined, undefined]);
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
    const facts = { pass: false, letter: true, nathuDead: false, nathuMet: true };
    expect(deedsOf(kept, false, facts)).toEqual({ ...plain, ...facts, wayIn: 'wall', pigeon: true, freed: true, book: true, bystanders: 1, timesSeen: 0 });
  });
});
