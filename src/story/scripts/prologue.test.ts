import { describe, expect, it } from 'vitest';
import { BETWEEN_SPEAKERS, readingSeconds } from '../../core/reading';
import type { Shot } from '../types';
import { prologue } from './prologue';
import type { StoryRefs } from './refs';

const refs = { player: { character: { root: null }, position: { x: 0, y: 0, z: -38 } }, followView: { pos: [0, 2, -42], look: [0, 1.5, 0] }, restorePlayer: () => undefined, cityDrawn: () => true };
const shots: Shot[] = prologue(refs as unknown as StoryRefs).shots.map((s) => (typeof s === 'function' ? s() : s));

describe('prologue', () => {
  it('leaves every line on screen long enough to read, and none cut off by the next shot', () => {
    for (const { lines = [], duration } of shots) {
      lines.forEach((line, i) => {
        const off = line.until ?? lines[i + 1]?.at ?? duration;
        expect(off - line.at, line.text).toBeGreaterThanOrEqual(readingSeconds(line.text) - 1e-9);
        expect(off, line.text).toBeLessThanOrEqual(duration);
        const next = lines[i + 1];
        if (next && next.speaker !== line.speaker) expect(next.at - off, next.text).toBeGreaterThanOrEqual(BETWEEN_SPEAKERS - 1e-9);
      });
    }
  });

  it('has no shot too short to take in', () => {
    // The black card with the game’s name is read at a glance.
    for (const { duration, black, lines } of shots) expect(duration, lines?.[0]?.text).toBeGreaterThanOrEqual(black ? 2 : 2.5);
  });

  it('keeps a second of silence after “I am right behind you”', () => {
    const shot = shots.find((s) => s.lines?.some((line) => /right behind you/.test(line.text)))!;
    expect(shot.duration - shot.lines!.at(-1)!.until!).toBeGreaterThanOrEqual(1);
  });

  it('gives everyone a face before he is asked to do anything', () => {
    const known = new Set(['arman']);
    for (const shot of shots) {
      if (shot.clearCast) known.clear();
      known.add('arman');
      for (const cue of shot.cast ?? []) {
        if (cue.role) known.add(cue.id);
        expect(known, `${cue.id} is on stage`).toContain(cue.id);
      }
    }
  });

  it('is over in about a hundred seconds', () => {
    expect(shots.reduce((sum, s) => sum + s.duration, 0)).toBeLessThan(101);
  });
});
