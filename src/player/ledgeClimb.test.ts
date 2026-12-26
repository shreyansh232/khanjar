import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyIntervals } from '../world/ledgeRows';
import { LEDGE_FACES, ledgeFaceOf, uOf } from '../world/ledges';
import { type ClimbInput, LedgeClimb, type LedgeStep } from './ledgeClimb';
import { RIG } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const still: ClimbInput = { up: false, down: false, side: 0, fast: false };
const at = (row: number, u: number) => new Vector3(-3.7, face.rows[row].feet, -20 - u);

function run(climb: LedgeClimb, input: ClimbInput, seconds: number): LedgeStep | 'drop' {
  let last: LedgeStep | 'drop' = climb.update(0, input);
  for (let t = 0; t < seconds && last !== 'drop' && !last.finished; t += 1 / 60) last = climb.update(1 / 60, input);
  return last;
}

/** Seconds to climb a face from the bottom to the roof holding up, or Infinity. */
function timeToRoof(f: typeof face, u: number): number {
  const climb = new LedgeClimb(f, 0, u, new Vector3(f.origin.x, f.rows[0].feet, f.origin.z).addScaledVector(
    new Vector3(f.along.x, 0, f.along.z), u).addScaledVector(new Vector3(f.normal.x, 0, f.normal.z), 0.7));
  let t = 0;
  for (let last: LedgeStep | 'drop' = climb.update(0, still); t < 20; t += 1 / 60) {
    last = climb.update(1 / 60, { ...still, up: true });
    if (last !== 'drop' && last.finished) return t;
  }
  return Infinity;
}

/** The body's height, the wrists' and how far each limb is on its hold. */
function whereHeIs({ position, targets }: LedgeStep): number[] {
  const share = targets?.share;
  return [position.y, targets?.handL?.y ?? 0, targets?.handR?.y ?? 0, share?.handL ?? 1, share?.handR ?? 1, share?.footL ?? 1, share?.footR ?? 1];
}

describe('LedgeClimb', () => {
  it('hangs free from the deep chhajja by both wrists, just under it', () => {
    const climb = new LedgeClimb(face, 0, 0, at(0, 0));
    const step = run(climb, still, 1) as LedgeStep;
    expect(step.anim).toBe('hangFree');
    expect(step.targets?.handL?.y).toBeCloseTo(face.rows[0].y - RIG.wristBelowGrip);
    expect(step.targets?.handR?.y).toBeCloseTo(face.rows[0].y - RIG.wristBelowGrip);
    expect(step.targets?.share).toEqual({ handL: 1, handR: 1 });
  });

  it('hangs braced from a string course, hands and soles held and the body left to the clip', () => {
    const climb = new LedgeClimb(face, 2, 0, at(2, 0));
    const step = run(climb, still, 1) as LedgeStep;
    expect(step.anim).toBe('hang');
    expect(step.targets?.share).toEqual({ handL: 1, handR: 1, footL: 1, footR: 1 });
    expect(step.targets?.wall).toBeDefined();
    expect(step.targets?.pelvis).toBeUndefined();
    expect(step.targets?.footL).toBeUndefined();
  });

  it('climbs all the way and mantles over the parapet onto the roof', () => {
    const climb = new LedgeClimb(face, 0, 0, at(0, 0));
    const steps: LedgeStep[] = [];
    let last: LedgeStep | 'drop' = climb.update(0, { ...still, up: true });
    for (let t = 0; t < 14 && last !== 'drop' && !last.finished; t += 1 / 60) {
      last = climb.update(1 / 60, { ...still, up: true });
      if (last !== 'drop') steps.push(last);
    }
    const end = steps.at(-1)!;
    expect(end.finished).toBe(true);
    expect(end.position.y).toBeCloseTo(7);
    expect(end.position.x).toBeLessThan(-4);
    // His root only rises on the way over: the clip lifts his feet clear of the parapet (tools/clips/top.py).
    const over = steps.filter((s) => s.anim === 'mantle');
    expect(over.length).toBeGreaterThan(30);
    over.slice(1).forEach((s, i) => expect(s.position.y).toBeGreaterThanOrEqual(over[i].position.y - 1e-6));
  });

  it('climbs the whole facade fast and without stopping', () => {
    const climb = new LedgeClimb(face, 0, 0, at(0, 0));
    let last: LedgeStep | 'drop' = climb.update(0, still);
    const frames: number[][] = [];
    for (let t = 0; t < 8 && last !== 'drop' && !last.finished; t += 1 / 60) {
      last = climb.update(1 / 60, { ...still, up: true });
      if (last !== 'drop') frames.push(whereHeIs(last));
    }
    expect(frames.length / 60).toBeLessThan(5);
    // No pause: body, hands and soles are never all still for more than a quarter second until the roof.
    let stalled = 0;
    let worst = 0;
    for (let i = 1; i < frames.length - 1; i++) {
      const moved = frames[i].some((value, k) => Math.abs(value - frames[i - 1][k]) > 1e-4);
      stalled = moved ? 0 : stalled + 1;
      worst = Math.max(worst, stalled);
    }
    expect(worst / 60).toBeLessThan(0.25);
  });

  it('shimmies to the very end of the span and no further', () => {
    const climb = new LedgeClimb(face, 0, 0, at(0, 0));
    run(climb, still, 1);
    const end = run(climb, { ...still, side: 1 }, 8) as LedgeStep;
    const [, limit] = bodyIntervals(face.rows[0])[0];
    expect(uOf(face, end.position)).toBeCloseTo(limit, 1);
  });

  it('lets go from the lowest ledge', () => {
    const climb = new LedgeClimb(face, 0, 0, at(0, 0));
    run(climb, still, 1);
    expect(run(climb, { ...still, down: true }, 1)).toBe('drop');
  });

  it('skirts a balcony on its own instead of stopping under it', () => {
    const balcony = LEDGE_FACES.find((f) => f.balconyU !== null)!;
    expect(timeToRoof(balcony, balcony.balconyU!)).toBeLessThan(8);
  });

  it('climbs every facade to the roof from its start of the sunshade', () => {
    for (const f of LEDGE_FACES) {
      const [start] = bodyIntervals(f.rows[0])[0];
      expect(timeToRoof(f, start + 0.3), `${f.buildingId} ${f.normal.x},${f.normal.z}`).toBeLessThan(10);
    }
  });

  it('lowers over the parapet from the roof into a hang on the top course, then climbs down it', () => {
    const top = face.rows.length - 1;
    const roof = new Vector3(-4.7, 7, -20);
    const climb = new LedgeClimb(face, top, 0, roof, undefined, 'lower');
    const first = climb.update(0, still) as LedgeStep;
    expect(first.position.y).toBeCloseTo(7, 0);
    const hung = run(climb, still, 2) as LedgeStep;
    expect(hung.position.y).toBeCloseTo(face.rows[top].feet);
    expect(hung.finished).toBe(false);
    const lower = run(climb, { ...still, down: true, fast: true }, 1) as LedgeStep;
    expect(lower.position.y).toBeLessThan(face.rows[top].feet - 0.3);
  });

  it('leaps along a course across the balcony gap and lands hanging on the far run', () => {
    const balcony = LEDGE_FACES.find((f) => f.balconyU !== null && f.rows.length > 3 && f.balconyU > -f.width / 2 + 2.4)!;
    const u = balcony.balconyU! - 2;
    const feet = new Vector3(balcony.origin.x, balcony.rows[1].feet, balcony.origin.z)
      .addScaledVector(new Vector3(balcony.along.x, 0, balcony.along.z), u)
      .addScaledVector(new Vector3(balcony.normal.x, 0, balcony.normal.z), 0.34);
    const climb = new LedgeClimb(balcony, 1, u, feet);
    run(climb, still, 1.2);
    expect(climb.leap(1)).toBe(true);
    const end = run(climb, still, 1.5) as LedgeStep;
    expect(uOf(balcony, end.position)).toBeGreaterThan(balcony.balconyU! + 1);
    expect(end.anim).toBe('hang');
    expect(climb.leap(-1) && climb.leap(1)).toBe(false);
  });

  it('has nothing to leap to along a course with no gap', () => {
    const plain = LEDGE_FACES.find((f) => f.balconyU === null && f.rows.length > 3)!;
    const feet = new Vector3(plain.origin.x, plain.rows[2].feet, plain.origin.z)
      .addScaledVector(new Vector3(plain.normal.x, 0, plain.normal.z), 0.34);
    const climb = new LedgeClimb(plain, 2, 0, feet);
    run(climb, still, 1.2);
    expect(climb.leap(1)).toBe(false);
  });
});
