import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ledgeFaceOf, uOf } from '../world/ledges';
import { type ClimbInput, LedgeClimb, type LedgeStep } from './ledgeClimb';
import { RIG } from './ledgePose';
import { LEDGE } from './ledgeTuning';

// A facade with a chhajja to hang under and string courses above it, a balcony breaking them at u 0.45..2.55.
const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const still: ClimbInput = { up: false, down: false, side: 0, fast: false };
const right = { ...still, side: 1 };
const left = { ...still, side: -1 };
const DT = 1 / 60;

/** Hanging on `row` at `u`, the catch behind him. */
function hangingOn(row: number, u: number): LedgeClimb {
  const at = new Vector3(face.origin.x + face.normal.x * 0.3, face.rows[row].feet, face.origin.z + face.normal.z * 0.3)
    .addScaledVector(new Vector3(face.along.x, 0, face.along.z), u);
  const climb = new LedgeClimb(face, row, u, at);
  frames(climb, still, 1.2);
  return climb;
}

function frames(climb: LedgeClimb, input: ClimbInput, seconds: number): LedgeStep[] {
  const steps: LedgeStep[] = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) steps.push(climb.update(DT, input) as LedgeStep);
  return steps;
}

const along = (step: LedgeStep) => uOf(face, step.position);
const onLedge = (wrist: Vector3, row: number) => Math.abs(wrist.y - (face.rows[row].y - RIG.wristBelowGrip)) < 1e-6;

describe('a step sideways', () => {
  it('walks him along a course at a steady pace while the key is held', () => {
    const climb = hangingOn(2, -4);
    frames(climb, right, 0.5);
    const steps = frames(climb, right, 2);
    const moved = steps.slice(1).map((s, i) => along(s) - along(steps[i]));
    expect(Math.min(...moved) / DT).toBeGreaterThan(0.6);
    expect((along(steps.at(-1)!) - along(steps[0])) / 2).toBeCloseTo(1.04, 1);
    expect(steps.every((s) => s.anim === 'shimmyR')).toBe(true);
  });

  it('never has both hands, or both soles, on their way', () => {
    const climb = hangingOn(2, -4);
    let before = frames(climb, right, DT)[0];
    for (const step of frames(climb, right, 2)) {
      const { handL, handR, footL, footR } = step.targets!;
      expect(onLedge(handL!, 2) || onLedge(handR!, 2)).toBe(true);
      const moved = [footL!.distanceTo(before.targets!.footL!), footR!.distanceTo(before.targets!.footR!)];
      expect(Math.min(...moved)).toBeLessThan(1e-3);
      before = step;
    }
  });

  it.each([0.02, 0.1, 0.2, 0.3, 0.4, 0.55])('ends on a hold within 0.3 s of letting go, %f s in', (held) => {
    const climb = hangingOn(2, -4);
    frames(climb, right, held);
    const after = frames(climb, still, 0.6);
    const hung = after.findIndex((s) => s.anim === 'hang');
    expect((hung + 1) * DT).toBeLessThanOrEqual(0.3 + DT);
    const { handL, handR } = after.at(-1)!.targets!;
    expect(onLedge(handL!, 2) && onLedge(handR!, 2)).toBe(true);
    expect(handL!.distanceTo(handR!)).toBeCloseTo(LEDGE.handSpacing);
  });

  it('turns back in the middle of a step without a jump', () => {
    const climb = hangingOn(2, -4);
    const out = frames(climb, right, 0.7);
    const back = frames(climb, left, 0.8);
    const all = [...out, ...back];
    const jumps = all.slice(1).map((s, i) => s.position.distanceTo(all[i].position));
    const reached = all.slice(1).map((s, i) => s.targets!.handL!.distanceTo(all[i].targets!.handL!));
    expect(Math.max(...jumps)).toBeLessThan(0.035);
    expect(Math.max(...reached)).toBeLessThan(0.12);
    expect(along(back.at(-1)!)).toBeLessThan(along(out.at(-1)!) - 0.3);
    expect(back.at(-1)!.anim).toBe('shimmyL');
  });

  it('stops short of the balcony by half the width of his hands', () => {
    const climb = hangingOn(2, -0.5);
    const last = frames(climb, right, 2).at(-1)!;
    expect(along(last)).toBeCloseTo(0.45 - LEDGE.handSpacing / 2, 2);
    expect(last.anim).toBe('hang');
  });

  it('still jumps the balcony when the jump comes in mid-step', () => {
    const climb = hangingOn(2, -0.3);
    frames(climb, right, 0.15);
    expect(climb.leap(1)).toBe(true);
    expect(along(frames(climb, still, LEDGE.leapTime + 0.1).at(-1)!)).toBeGreaterThan(2.5);
  });

  it('reaches up once the step under way is done when W is pressed in it', () => {
    const climb = hangingOn(2, -4);
    frames(climb, right, 0.6);
    const after = frames(climb, { ...still, up: true }, 0.6);
    expect(after.findIndex((s) => s.anim.startsWith('reachUp'))).toBeGreaterThan(-1);
    expect(after.findIndex((s) => s.anim.startsWith('reachUp')) * DT).toBeLessThan(0.45);
  });

  it('goes hand over hand under the chhajja with his legs hanging', () => {
    const climb = hangingOn(0, -4);
    const steps = frames(climb, left, 1);
    expect(steps.at(-1)!.anim).toBe('shimmyFreeL');
    expect(steps.at(-1)!.targets!.footL).toBeUndefined();
    expect(steps.at(-1)!.targets!.share).toEqual({ handL: 1, handR: 1 });
  });
});

describe('after the step', () => {
  it('lets his hips run a little past and back, with no jump', () => {
    const climb = hangingOn(2, -4);
    frames(climb, right, 0.3);
    const steps = frames(climb, still, 1);
    const moved = steps.slice(1).map((s, i) => s.position.distanceTo(steps[i].position));
    expect(Math.max(...moved)).toBeLessThan(0.035);
    const rest = along(steps.at(-1)!);
    expect(Math.max(...steps.map(along))).toBeGreaterThan(rest + 0.005);
    expect(Math.max(...steps.map(along))).toBeLessThan(rest + 0.06);
  });
});
