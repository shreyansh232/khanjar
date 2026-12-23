import { describe, expect, it } from 'vitest';
import { MOVE } from './locomotion';
import { driveAccel, Momentum, turnFirst } from './motion';

const DT = 1 / 60;
const run = (m: Momentum, seconds: number, speed: number, turning = 0): number => {
  let top = 0;
  for (let t = 0; t < seconds; t += DT) top = m.runSpeed(DT, true, speed, turning);
  return top;
};

describe('driveAccel', () => {
  it('pushes hardest from a standstill and fades toward top speed', () => {
    expect(driveAccel(0, MOVE.runSpeed)).toBe(MOVE.accel);
    expect(driveAccel(MOVE.runSpeed, MOVE.runSpeed)).toBeCloseTo(MOVE.accel * (1 - MOVE.accelFade));
  });
});

describe('Momentum', () => {
  it('builds a straight run into a sprint and starts over after a sharp turn', () => {
    const m = new Momentum();
    expect(run(m, MOVE.sprintAfter - 0.1, MOVE.runSpeed)).toBe(MOVE.runSpeed);
    expect(run(m, MOVE.sprintBuild + 0.2, MOVE.runSpeed)).toBeCloseTo(MOVE.sprintSpeed);
    expect(run(m, 0.5, MOVE.sprintSpeed, MOVE.sprintTurn * 2)).toBe(MOVE.runSpeed);
  });

  it('plants a foot to run back the way he came, until he has all but stopped', () => {
    const m = new Momentum();
    const back = { x: 0, z: -1 };
    expect(m.plants({ x: 0, z: MOVE.runSpeed }, back)).toBe(true);
    expect(m.plants({ x: 0, z: 2 }, back)).toBe(true);
    expect(m.plants({ x: 0, z: 0.5 }, back)).toBe(false);
  });

  it('does not plant for an ordinary turn or a slow walk', () => {
    expect(new Momentum().plants({ x: 0, z: MOVE.runSpeed }, { x: 1, z: 0 })).toBe(false);
    expect(new Momentum().plants({ x: 0, z: MOVE.walkSpeed }, { x: 0, z: -1 })).toBe(false);
  });
});

describe('turnFirst', () => {
  it('holds him back only while he faces well away from where he is going', () => {
    expect(turnFirst(0.3)).toBe(1);
    expect(turnFirst(Math.PI)).toBeCloseTo(MOVE.turnFirst);
  });
});
