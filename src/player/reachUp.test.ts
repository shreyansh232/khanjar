import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { REACH_UP } from '../characters/motion/climbClips';
import { ledgeFaceOf } from '../world/ledges';
import { type ClimbInput, LedgeClimb, type LedgeStep } from './ledgeClimb';
import { bodyPoint, poseAt, wristTarget } from './ledgePose';
import { LEDGE } from './ledgeTuning';
import { CHAIN_AT, EASE, holdShare, riseAt } from './reachUp';

/** The fort's curtain wall: string courses all the way up, 1.26 m apart. */
const wall = ledgeFaceOf('fw-s1', { x: 0, z: -1 })!;
const still: ClimbInput = { up: false, down: false, side: 0, fast: false };
const up: ClimbInput = { ...still, up: true };
const DT = 1 / 60;

function hangingOn(row: number): LedgeClimb {
  const climb = new LedgeClimb(wall, row, 0, bodyPoint(wall, poseAt(row, 0)));
  for (let t = 0; t < 1; t += DT) climb.update(DT, still);
  return climb;
}

/** Every frame of `seconds` of climbing on `input`. */
function frames(climb: LedgeClimb, input: ClimbInput, seconds: number): LedgeStep[] {
  return Array.from({ length: Math.round(seconds / DT) }, () => climb.update(DT, input) as LedgeStep);
}

describe('holdShare', () => {
  it('is whole on a hold, gone in flight and eased between', () => {
    const moves = [[0.2, 0.6]] as const;
    expect(holdShare(moves, 0.1)).toBe(1);
    expect(holdShare(moves, 0.4)).toBe(0);
    expect(holdShare(moves, 0.9)).toBe(1);
    expect(holdShare(moves, 0.2 + EASE / 2)).toBeCloseTo(0.5);
    expect(holdShare(moves, 0.6 - EASE / 2)).toBeCloseTo(0.5);
  });

  it('takes a limb that moves twice off its hold both times', () => {
    const moves = [[0.1, 0.35], [0.6, 0.9]] as const;
    expect([0.22, 0.5, 0.75].map((t) => holdShare(moves, t))).toEqual([0, 1, 0]);
  });
});

describe('riseAt', () => {
  it('reads the samples as evenly spaced in time', () => {
    const rise = [0, 0.1, 0.8, 1];
    expect([0, 1 / 3, 0.5, 1, 2].map((t) => riseAt(rise, t))).toEqual([0, 0.1, expect.closeTo(0.45), 1, 1]);
  });
});

describe('a reach played from its clip', () => {
  it('lasts its time, and quicker when free-running', () => {
    for (const [fast, seconds] of [[false, LEDGE.reachUpTime], [true, LEDGE.quickReachUpTime]] as const) {
      const steps = frames(hangingOn(2), { ...up, fast }, 0.4);
      expect(steps[0].clipTime).toBeCloseTo((DT / seconds) * REACH_UP.R.duration);
      expect(steps.at(-1)!.clipTime).toBeCloseTo((0.4 / seconds) * REACH_UP.R.duration);
    }
  });

  it('keeps each hand still on its hold until the clip lets it go, and lands it on the next one', () => {
    const climb = hangingOn(2);
    const [from, to] = [poseAt(2, 0), poseAt(3, 0)];
    const steps = frames(climb, up, LEDGE.reachUpTime);
    const lead = steps[0].anim === 'reachUpR' ? 'R' : 'L';
    steps.forEach((step, i) => {
      const t = ((i + 1) * DT) / LEDGE.reachUpTime;
      for (const hand of ['L', 'R'] as const) {
        // The leading hand keeps its hold a little longer than the clip's does (reachUp.ts).
        const [off, on] = REACH_UP[lead][hand === lead ? 'lead' : 'trail'];
        const held = t <= off ? from : t >= on ? to : null;
        if (held) expect(step.targets![`hand${hand}`]!.distanceTo(wristTarget(wall, held.grips[hand]))).toBeLessThan(1e-6);
      }
    });
  });

  it('takes the body up by the clip\'s curve', () => {
    const climb = hangingOn(2);
    const steps = frames(climb, up, LEDGE.reachUpTime / 2);
    const lead = steps[0].anim === 'reachUpR' ? 'R' : 'L';
    const [from, to] = [wall.rows[2].feet, wall.rows[3].feet];
    expect(steps.at(-1)!.position.y).toBeCloseTo(from + (to - from) * riseAt(REACH_UP[lead].rise, 0.5), 1);
  });

  it('chains with the other hand leading, before the step that would only settle him', () => {
    const steps = frames(hangingOn(2), up, 2.5);
    const names = steps.map((s) => s.anim).filter((name, i, all) => name !== all[i - 1]);
    const [first, second, third] = names;
    expect([first, second].sort()).toEqual(['reachUpL', 'reachUpR']);
    expect(third).toBe(first);
    const lead = first === 'reachUpR' ? 'R' : 'L';
    expect(steps.findIndex((s) => s.anim === second) * DT).toBeCloseTo(CHAIN_AT[lead] * LEDGE.reachUpTime, 1);
  });

  it('asked for once the last step has begun, lets that foot come down first', () => {
    const climb = hangingOn(2);
    const first = frames(climb, up, DT)[0];
    const lead = first.anim === 'reachUpR' ? 'R' : 'L';
    frames(climb, still, CHAIN_AT[lead] * LEDGE.reachUpTime + DT);
    const late = frames(climb, up, (1 - CHAIN_AT[lead]) * LEDGE.reachUpTime);
    const next = late.findIndex((s) => s.anim !== first.anim);
    expect(next * DT).toBeGreaterThan((1 - CHAIN_AT[lead]) * LEDGE.reachUpTime - 4 * DT);
  });

  it('comes to rest in the hang when the keys are let go, without a jump', () => {
    const climb = hangingOn(2);
    frames(climb, up, DT);
    const steps = frames(climb, still, LEDGE.reachUpTime + 0.2);
    expect(steps.at(-1)!.anim).toBe('hang');
    expect(steps.at(-1)!.position.y).toBeCloseTo(wall.rows[3].feet);
    const moved = steps.map((s, i) => (i ? s.position.distanceTo(steps[i - 1].position) : 0));
    expect(Math.max(...moved)).toBeLessThan(0.12);
  });

  it('hands the soles back to the old moves where the clip left them', () => {
    const climb = hangingOn(3);
    const held = climb.update(DT, still) as LedgeStep;
    const { soles } = held.targets!.wall!;
    soles.L.set(1, 2, 3);
    soles.R.copy(soles.L).add(new Vector3(0.3, 0, 0));
    const shimmy = climb.update(DT, { ...still, side: 1 }) as LedgeStep;
    expect(shimmy.targets!.footL!.distanceTo(soles.L)).toBeLessThan(0.15);
  });
});

describe('a reach down', () => {
  const down: ClimbInput = { ...still, down: true };

  it('has both hands on the holds below before a key still held takes him on, and only ever goes down', () => {
    const climb = hangingOn(3);
    const steps = frames(climb, down, 1.2);
    expect(steps[0].anim).toMatch(/^reachDown/);
    const next = steps.findIndex((s) => s.anim !== steps[0].anim);
    expect(next).toBeGreaterThan(0);
    const below = poseAt(2, 0);
    for (const hand of ['L', 'R'] as const) {
      expect(steps[next - 1].targets![`hand${hand}`]!.distanceTo(wristTarget(wall, below.grips[hand]))).toBeLessThan(1e-6);
      expect(steps[next - 1].targets!.share![`hand${hand}`]).toBe(1);
    }
    const dropped = steps.map((s, i) => (i ? steps[i - 1].position.y - s.position.y : 0));
    expect(Math.min(...dropped)).toBeGreaterThan(-0.005);
    expect(Math.max(...dropped)).toBeLessThan(0.15);
  });

  it('starts with the hand it is named after', () => {
    const [step] = frames(hangingOn(3), down, 0.08).slice(-1);
    const [first, second] = step.anim === 'reachDownL' ? (['L', 'R'] as const) : (['R', 'L'] as const);
    expect(step.targets!.share![`hand${first}`]).toBeLessThan(1);
    expect(step.targets!.share![`hand${second}`]).toBe(1);
  });
});
