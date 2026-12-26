import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { LimbTargets } from '../core/types';
import { SwingCut } from './swingCut';

const DT = 1 / 60;
const man = (): { given: Array<LimbTargets | null>; setLimbTargets: (targets: LimbTargets | null) => void } => {
  const given: Array<LimbTargets | null> = [];
  return { given, setLimbTargets: (targets) => given.push(targets) };
};

describe('SwingCut', () => {
  it('leaves a man with no blow under way to his own limbs', () => {
    const archer = man();
    new SwingCut().turn(archer, DT);
    expect(archer.given).toEqual([]);
  });

  it('turns the arm fully as the blow lands, and hands it back after', () => {
    const [cut, guard, at] = [new SwingCut(), man(), new Vector3(0, 1.5, 0)];
    // Told every frame of the wind-up, the point only until the blow is committed; then the blow lands and it is told no more.
    for (let left = 0.5; left > 0; left -= DT) {
      cut.due(left, left > 0.25 ? at : undefined);
      cut.turn(guard, DT);
    }
    cut.turn(guard, DT);
    const landed = guard.given.at(-1)!;
    expect(landed.cut!.weight).toBeCloseTo(1, 2);
    expect(landed.cut!.at).toBe(at);
    for (let i = 0; i < 30; i++) cut.turn(guard, DT);
    expect(guard.given.at(-1)).toBeNull();
    expect(guard.given[0]).toBeNull();
    expect(guard.given.length).toBeLessThan(50);
  });
});
