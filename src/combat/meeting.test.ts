import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bladeMeeting } from './meeting';

const span = (x: number, z: number, near = 0.6, far = 1.1) => ({ shoulder: new Vector3(x, 1.4, z), near, far });
const within = (point: Vector3, { shoulder, near, far }: ReturnType<typeof span>): boolean => {
  const away = point.distanceTo(shoulder);
  return away >= near && away <= far;
};

describe('where two blades meet', () => {
  const struck = new Vector3(0, 1.3, 1.2);
  const from = new Vector3(0, 0, 0);

  it('is out from what was struck at, toward the man who struck, with nothing to bound it', () => {
    expect(bladeMeeting(struck, from, [null, null]).distanceTo(new Vector3(0, 1.3, 0.8))).toBeCloseTo(0);
  });

  it('is within what both can reach, however they stand', () => {
    for (let gap = 0.8; gap <= 1.6; gap += 0.1) {
      for (const sway of [-0.15, 0, 0.15]) {
        const both = [span(-0.2, sway), span(0.2, gap - sway)] as const;
        const met = bladeMeeting(new Vector3(0, 1.3, gap), from, both);
        for (const each of both) expect(within(met, each)).toBe(true);
      }
    }
  });

  it('stays on the side of what was struck at: low for a cut at the legs, high for one at the head', () => {
    const both = [span(-0.2, 0), span(0.2, 1)];
    expect(bladeMeeting(new Vector3(0, 0.7, 1), from, both).y).toBeLessThan(1.1);
    expect(bladeMeeting(new Vector3(0, 1.7, 1), from, both).y).toBeGreaterThan(1.7);
  });

  it('meets a blade that reaches little farther than its hand at its tip: the blow drives the shoulder on', () => {
    const dagger = span(0, 1, 0.55, 0.65);
    const met = bladeMeeting(struck, from, [dagger]);
    expect(met.distanceTo(dagger.shoulder)).toBeCloseTo(0.65);
  });
});
