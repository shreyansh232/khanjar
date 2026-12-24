import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { REACH_UP } from '../characters/motion/climbClips';
import { ledgeFaceOf } from '../world/ledges';
import { type ClimbInput, LedgeClimb, type LedgeStep } from './ledgeClimb';
import { bodyPoint, poseAt, wristTarget } from './ledgePose';
import { LEDGE } from './ledgeTuning';
import { CHAIN_AT, climbedAt, EASE, holdShare, riseAt, timingFor } from './reachUp';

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
  it('reads the captured samples as evenly spaced in time', () => {
    const rise = [0, 0.1, 0.8, 1];
    expect([0, 1 / 3, 2 / 3, 1, 2].map((t) => riseAt(rise, t))).toEqual([0, 0.1, 0.8, 1, 1].map((v) => expect.closeTo(v)));
  });

  it('runs through them without a step in its speed, rising all the way', () => {
    const { rise } = REACH_UP.R;
    const heights = Array.from({ length: 201 }, (_, i) => riseAt(rise, i / 200));
    const steps = heights.slice(1).map((height, i) => height - heights[i]);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    steps.slice(1).forEach((step, i) => expect(Math.abs(step - steps[i])).toBeLessThan(0.0015));
  });
});

describe('a course higher than the clips are made for', () => {
  const clip = REACH_UP.R;

  it('is climbed as captured up to that height', () => {
    expect(timingFor('R', 0.8)).toEqual(clip);
    for (const t of [0.2, 0.5, 0.9]) expect(climbedAt(clip, 0.8, t)).toBeCloseTo(riseAt(clip.rise, t));
  });

  it('keeps the body where the clip can reach each hold, for as long as that hand is on it', () => {
    const height = 1.3;
    const timing = timingFor('R', height);
    expect(timing.trail[0]).toBeLessThan(clip.trail[0]);
    expect(timing.lead[1]).toBeGreaterThan(clip.lead[1]);
    // The trailing hand's hold is below him as the clip has it; so is the leading one's above him.
    for (const t of [0, timing.trail[0] / 2, timing.trail[0]]) {
      expect(height * climbedAt(timing, height, t)).toBeCloseTo(riseAt(clip.rise, t));
    }
    for (const t of [timing.lead[1], 0.8, 1]) {
      expect(height - height * climbedAt(timing, height, t)).toBeCloseTo(1 - riseAt(clip.rise, t));
    }
  });
});

describe('a captured reach', () => {
  it('lasts its time, and quicker when free-running', () => {
    for (const [fast, seconds] of [[false, LEDGE.reachUpTime], [true, LEDGE.quickReachUpTime]] as const) {
      const steps = frames(hangingOn(2), { ...up, fast }, 0.4);
      expect(steps[0].clipTime).toBeCloseTo((DT / seconds) * REACH_UP.R.duration);
      expect(steps.at(-1)!.clipTime).toBeCloseTo((0.4 / seconds) * REACH_UP.R.duration);
    }
  });

  it('keeps each hand still on its hold until the capture lets it go, and lands it on the next one', () => {
    const climb = hangingOn(2);
    const [from, to] = [poseAt(2, 0), poseAt(3, 0)];
    const steps = frames(climb, up, LEDGE.reachUpTime);
    const lead = steps[0].anim === 'reachUpR' ? 'R' : 'L';
    steps.forEach((step, i) => {
      const t = ((i + 1) * DT) / LEDGE.reachUpTime;
      for (const hand of ['L', 'R'] as const) {
        const [off, on] = timingFor(lead, wall.rows[3].feet - wall.rows[2].feet)[hand === lead ? 'lead' : 'trail'];
        const held = t <= off ? from : t >= on ? to : null;
        if (held) expect(step.targets![`hand${hand}`]!.distanceTo(wristTarget(wall, held.grips[hand]))).toBeLessThan(1e-6);
      }
    });
  });

  it('takes the body up by the captured curve', () => {
    const climb = hangingOn(2);
    const steps = frames(climb, up, LEDGE.reachUpTime / 2);
    const lead = steps[0].anim === 'reachUpR' ? 'R' : 'L';
    const [from, to] = [wall.rows[2].feet, wall.rows[3].feet];
    const done = climbedAt(timingFor(lead, to - from), to - from, 0.5);
    expect(steps.at(-1)!.position.y).toBeCloseTo(from + (to - from) * done, 1);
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

  it('goes on into the next reach without stopping or jumping', () => {
    const steps = frames(hangingOn(2), up, 2.5);
    const second = steps.findIndex((s, i) => i > 0 && s.anim !== steps[i - 1].anim);
    const rises = steps.slice(second - 3, second + 4).map((s, i, all) => (i ? (s.position.y - all[i - 1].position.y) / DT : 0)).slice(1);
    for (const speed of rises) expect(speed).toBeGreaterThan(0.1);
    rises.slice(1).forEach((speed, i) => expect(Math.abs(speed - rises[i])).toBeLessThan(0.3));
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

  it('comes to rest in the hang when the keys are let go, his weight sinking and coming back', () => {
    const climb = hangingOn(2);
    frames(climb, up, DT);
    const steps = frames(climb, still, LEDGE.reachUpTime + LEDGE.settle.time + 0.2);
    const landed = steps.findIndex((s) => s.anim === 'hang');
    const heights = steps.slice(landed).map((s) => s.position.y);
    expect(heights.at(-1)).toBeCloseTo(wall.rows[3].feet);
    expect(wall.rows[3].feet - Math.min(...heights)).toBeCloseTo(LEDGE.settle.sag, 2);
    const moved = steps.map((s, i) => (i ? s.position.distanceTo(steps[i - 1].position) : 0));
    expect(Math.max(...moved)).toBeLessThan(0.12);
  });

  it('hands the soles back to the old moves where the capture left them', () => {
    const climb = hangingOn(3);
    const held = climb.update(DT, still) as LedgeStep;
    const { soles } = held.targets!.wall!;
    soles.L.set(1, 2, 3);
    soles.R.copy(soles.L).add(new Vector3(0.3, 0, 0));
    const shimmy = climb.update(DT, { ...still, side: 1 }) as LedgeStep;
    expect(shimmy.targets!.footL!.distanceTo(soles.L)).toBeLessThan(0.15);
  });
});
