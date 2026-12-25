import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Wall } from '../core/types';
import { Planted, SETTLE } from './planted';

const DT = 1 / 60;
/** A wall facing +z at z = 0: a sole stands 0.1 off it. */
const wall: Wall = {
  normal: new Vector3(0, 0, 1),
  face: new Vector3(),
  foothold: (ankle, out) => out.copy(ankle).setZ(0.1),
  soles: { L: new Vector3(), R: new Vector3() },
  on: { handL: 0, handR: 0, footL: 0, footR: 0 },
};
const ankle = (y: number): Vector3 => new Vector3(0, y, 0.3);

/** A foot that has stepped onto the clip's place at height `y` and is standing there. */
function standing(y: number): Planted {
  const foot = new Planted();
  foot.take(ankle(y));
  for (let t = 0; t <= SETTLE.time + DT; t += DT) foot.hold(wall, ankle(y), 1, DT);
  return foot;
}

describe('Planted', () => {
  it('steps from where the foot was to the stone, not in one frame', () => {
    const foot = new Planted();
    foot.take(new Vector3(0, 0, 0.5));
    let last = new Vector3(0, 0, 0.5);
    for (let t = 0; t <= SETTLE.time + DT; t += DT) {
      const at = foot.hold(wall, ankle(1), 1, DT).clone();
      expect(at.distanceTo(last)).toBeLessThan(0.15);
      last = at;
    }
    expect(last).toEqual(new Vector3(0, 1, 0.1));
  });

  it('leaves a foot that already stands near there exactly where it is', () => {
    const foot = new Planted();
    const stood = new Vector3(0.05, 1, 0.1);
    foot.take(stood);
    for (let t = 0; t <= SETTLE.time; t += DT) expect(foot.hold(wall, ankle(1), 1, DT)).toEqual(stood);
  });

  it('does not slide while the move keeps it on, wherever the clip goes', () => {
    const foot = standing(1);
    for (const y of [1.05, 1.2, 1.4]) expect(foot.hold(wall, ankle(y), 1, DT).y).toBe(1);
  });

  it('keeps its hold while leaving it, and takes the clip\'s new place coming down', () => {
    const foot = standing(1);
    for (const share of [0.7, 0.3]) expect(foot.hold(wall, ankle(1.3), share, DT).y).toBe(1);
    foot.hold(wall, ankle(1.5), 0, DT);
    for (const share of [0.3, 0.7, 1]) foot.hold(wall, ankle(1.6), share, DT);
    expect(foot.hold(wall, ankle(1.9), 1, DT).y).toBe(1.6);
  });

  it('does not shift when the next clip, taking over, has it fully down', () => {
    const foot = standing(1);
    for (const share of [0, 0.5, 0.93]) foot.hold(wall, ankle(1.5), share, DT);
    expect(foot.hold(wall, ankle(1.7), 1, DT).y).toBe(1.5);
  });
});
