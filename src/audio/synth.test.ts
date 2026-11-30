import { describe, expect, it } from 'vitest';
import { renderSynth, SYNTH } from './synth';

const RATE = 22050;

describe('synthesised sounds', () => {
  for (const stem of Object.keys(SYNTH)) {
    it(`${stem} is audible, bounded and ends quietly`, () => {
      const data = renderSynth(`${stem}_1`, RATE)!;
      expect(data.length).toBeGreaterThan(RATE * 0.1);
      let peak = 0;
      let nan = false;
      for (const v of data) {
        peak = Math.max(peak, Math.abs(v));
        if (!Number.isFinite(v)) nan = true;
      }
      expect(nan).toBe(false);
      expect(peak).toBeGreaterThan(0.3);
      expect(peak).toBeLessThanOrEqual(0.9 + 1e-6);
      expect(Math.abs(data[data.length - 1])).toBeLessThan(0.01);
    });
  }

  it('variants differ and renders are repeatable', () => {
    const a = renderSynth('arrow_thud_1', RATE)!;
    const b = renderSynth('arrow_thud_2', RATE)!;
    expect(a).not.toEqual(b);
    expect(renderSynth('arrow_thud_1', RATE)).toEqual(a);
  });

  it('ignores unknown names', () => {
    expect(renderSynth('stab_1', RATE)).toBeNull();
  });
});
