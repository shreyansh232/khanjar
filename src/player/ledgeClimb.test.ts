import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ledgeFaceOf } from '../world/ledges';
import { LedgeClimb, type LedgeStep } from './ledgeClimb';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const still = { up: false, down: false, side: 0, fast: false };

function run(climb: LedgeClimb, input: typeof still, seconds: number): LedgeStep | 'drop' {
  let last: LedgeStep | 'drop' = climb.update(0, input);
  for (let t = 0; t < seconds && last !== 'drop' && !last.finished; t += 1 / 60) last = climb.update(1 / 60, input);
  return last;
}

describe('LedgeClimb', () => {
  it('hangs from the caught ledge with both hands on it', () => {
    const climb = new LedgeClimb(face, 0, 0, new Vector3(-3.7, 1, 0));
    const step = run(climb, still, 1) as LedgeStep;
    expect(step.anim).toBe('hang');
    expect(step.targets?.handL?.y).toBeCloseTo(face.rows[0].y);
    expect(step.targets?.handR?.y).toBeCloseTo(face.rows[0].y);
  });

  it('reaches up one hand at a time', () => {
    const climb = new LedgeClimb(face, 1, 0, new Vector3(-3.7, 2, 0));
    run(climb, still, 1);
    climb.update(0.01, { ...still, up: true });
    const mid = climb.update(0.3, { ...still, up: true }) as LedgeStep;
    const [l, r] = [mid.targets!.handL!.y, mid.targets!.handR!.y];
    expect(Math.abs(l - r)).toBeGreaterThan(0.3);
  });

  it('climbs all the way and mantles onto the roof', () => {
    const climb = new LedgeClimb(face, 0, 0, new Vector3(-3.7, 1, 0));
    const end = run(climb, { ...still, up: true }, 12) as LedgeStep;
    expect(end.finished).toBe(true);
    expect(end.position.y).toBeCloseTo(7);
    expect(end.position.x).toBeLessThan(-4);
  });

  it('shimmies sideways along a ledge and lets go from the lowest one', () => {
    const climb = new LedgeClimb(face, 0, 0, new Vector3(-3.7, 1, 0));
    run(climb, still, 1);
    const moved = run(climb, { ...still, side: 1 }, 1.2) as LedgeStep;
    expect(Math.abs(moved.position.z - -20)).toBeGreaterThan(0.4);
    expect(run(climb, { ...still, down: true }, 1)).toBe('drop');
  });
});
