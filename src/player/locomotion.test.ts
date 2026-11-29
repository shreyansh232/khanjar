import { describe, expect, it } from 'vitest';
import {
  MOVE, approachVec, gaitFor, inputDirection, locomotionAnim, speedFor, turnToward, wrapAngle, yawOf,
} from './locomotion';

describe('inputDirection', () => {
  it('W goes where the camera looks', () => {
    const d = inputDirection(0, 1, 0);
    expect(d.x).toBeCloseTo(0);
    expect(d.z).toBeCloseTo(1);
  });

  it('D strafes to screen-right (-X when looking along +Z)', () => {
    const d = inputDirection(0, 0, 1);
    expect(d.x).toBeCloseTo(-1);
    expect(d.z).toBeCloseTo(0);
  });

  it('follows the camera yaw and normalises diagonals', () => {
    const d = inputDirection(Math.PI / 2, 1, 1);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
    expect(d.x).toBeCloseTo(Math.SQRT1_2);
    expect(d.z).toBeCloseTo(Math.SQRT1_2);
  });

  it('is zero with no keys', () => {
    expect(inputDirection(1, 0, 0)).toEqual({ x: 0, z: 0 });
  });
});

describe('approachVec', () => {
  it('moves by at most maxDelta', () => {
    const v = approachVec(0, 0, 10, 0, 2);
    expect(v).toEqual({ x: 2, z: 0 });
  });

  it('lands exactly on the target when close', () => {
    expect(approachVec(1, 1, 1.5, 1, 2)).toEqual({ x: 1.5, z: 1 });
  });
});

describe('angles', () => {
  it('wraps into (-π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI / 2 - 2 * Math.PI)).toBeCloseTo(-Math.PI / 2);
  });

  it('turns along the shorter arc', () => {
    // From 170° to -170° should go up through 180°, not back through 0.
    const from = (170 * Math.PI) / 180;
    const to = (-170 * Math.PI) / 180;
    const next = turnToward(from, to, 0.05);
    expect(wrapAngle(next - from)).toBeCloseTo(0.05);
  });

  it('snaps when within one step', () => {
    expect(turnToward(0, 0.01, 0.1)).toBeCloseTo(0.01);
  });

  it('yaw 0 faces +Z', () => {
    expect(yawOf(0, 1)).toBe(0);
    expect(yawOf(1, 0)).toBeCloseTo(Math.PI / 2);
  });
});

describe('gait and animation', () => {
  it('maps input to gait and speed', () => {
    expect(gaitFor(false, true)).toBe('idle');
    expect(gaitFor(true, false)).toBe('walk');
    expect(gaitFor(true, true)).toBe('run');
    expect(speedFor('run')).toBeGreaterThan(speedFor('walk') * 2);
    expect(speedFor('idle')).toBe(0);
  });

  it('chooses jump, fall, climb and gait loops', () => {
    expect(locomotionAnim('air', 'run', 3, 0.1)).toBe('jump');
    expect(locomotionAnim('air', 'run', -1, 0.5)).toBe('fall');
    expect(locomotionAnim('air', 'walk', -1, 0.05)).toBe('walk');
    expect(locomotionAnim('climb', 'idle', 0, 0)).toBe('climb');
    expect(locomotionAnim('ground', 'run', 0, 0)).toBe('run');
  });
});

describe('jump tuning', () => {
  it('a running jump clears a 2 m alley onto a roof 1.5 m higher', () => {
    // Take off 0.3 m before the edge; must be above the far roof minus the step height on reaching it.
    const stepHeight = 0.45;
    const reach = 2 + 0.3 + 0.3;
    const t = reach / MOVE.runSpeed;
    const y = MOVE.jumpSpeed * t - 0.5 * MOVE.gravity * t * t;
    expect(y).toBeGreaterThan(1.5 - stepHeight + 0.2);
  });
});
