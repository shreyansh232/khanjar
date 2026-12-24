import { describe, expect, it } from 'vitest';
import type { Shot } from '../types';
import { prologue } from './prologue';
import type { StoryRefs } from './refs';

const refs = { player: { character: { root: null }, position: { x: 0, y: 0, z: -38 } }, followView: { pos: [0, 2, -42], look: [0, 1.5, 0] }, restorePlayer: () => undefined, cityDrawn: () => true };
const shots: Shot[] = prologue(refs as unknown as StoryRefs).shots.map((s) => (typeof s === 'function' ? s() : s));

describe('prologue', () => {
  it('leaves every line on screen long enough to read', () => {
    for (const { lines = [], duration } of shots) {
      lines.forEach((line, i) => expect((lines[i + 1]?.at ?? duration) - line.at, line.text).toBeGreaterThan(0.6 + line.text.length / 24));
    }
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

  it('is over in under two minutes', () => {
    expect(shots.reduce((sum, s) => sum + s.duration, 0)).toBeLessThan(120);
  });
});
