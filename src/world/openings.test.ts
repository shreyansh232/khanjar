import { describe, expect, it } from 'vitest';
import { isOpening, measureOpening } from './openings';
import { place } from './batch';
import { archPanel, UNIT_BOX } from './shapes';

const put = (source: typeof UNIT_BOX | ReturnType<typeof archPanel>, at: ReturnType<typeof place>) => source.toNonIndexed().applyMatrix4(at);

describe('openings', () => {
  it('knows a doorway from a bar, a kettle and a hatch in a floor', () => {
    expect(isOpening(put(archPanel(1.2, 2), place(3, 0, 4, Math.PI / 2)))).toBe(true);
    expect(isOpening(put(UNIT_BOX, place(0, 1, 0, 0, 0.6, 0.8, 0.01)))).toBe(true);
    expect(isOpening(put(UNIT_BOX, place(0, 0, 0, 0, 0.07, 2.8, 0.07)))).toBe(false);
    expect(isOpening(put(UNIT_BOX, place(0, 0, 0, 0, 0.5, 0.5, 0.5)))).toBe(false);
    expect(isOpening(put(UNIT_BOX, place(0, 0, 0, 0, 1.2, 0.02, 1.2)))).toBe(false);
  });

  it('measures from the middle of the sill to the right hand of whoever looks out, whichever way the wall faces', () => {
    for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const panel = put(archPanel(1.2, 2), place(30, 5, -40, turn));
      isOpening(panel);
      measureOpening(panel);
      const uv = panel.getAttribute('uv');
      const own = archPanel(1.2, 2).toNonIndexed().getAttribute('position');
      for (let i = 0; i < uv.count; i++) {
        expect(uv.getX(i)).toBeCloseTo(own.getX(i), 4);
        expect(uv.getY(i)).toBeCloseTo(own.getY(i), 4);
      }
      expect(panel.getAttribute('color').getX(0)).toBeCloseTo(0.6, 4);
      expect(panel.getAttribute('color').getZ(0)).toBeGreaterThan(0);
    }
  });

  it('marks a square window as flat on top', () => {
    const window = put(UNIT_BOX, place(0, 1, 0, 0, 0.6, 0.8, 0.01));
    isOpening(window);
    measureOpening(window);
    expect(window.getAttribute('color').getZ(0)).toBeLessThan(0);
    expect(window.getAttribute('color').getY(0)).toBeCloseTo(0.8, 4);
  });
});
