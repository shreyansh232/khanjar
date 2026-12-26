import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { driven, strike } from './combatMoves';

const DT = 1 / 60;
/** Plays a strike at a man `gap` m beyond blade's length; returns the gap left at contact and when that was. */
function play(gap: number, runIn = 0): { left: number; at: number; after: number } {
  let z = 0;
  let time = 0;
  let hit: { left: number; at: number } | null = null;
  const move = strike({
    anim: 'slash1', hitAt: 0.18, duration: 0.48, face: () => 0, gap: () => gap - z, stepSpeed: 8, runIn, runSpeed: 7,
    onHit: () => { hit = { left: gap - z, at: time }; },
  });
  let step = move.update(DT);
  for (; !step.done; step = move.update(DT)) {
    z += (step.drive?.z ?? 0) * DT;
    time += DT;
  }
  return { ...hit!, after: z - (gap - hit!.left) };
}

describe('strike', () => {
  it('brings him to blade\'s length as the blow lands, and he stays there', () => {
    for (const gap of [0.2, 0.9, -0.2]) {
      const { left, after } = play(gap);
      expect(Math.abs(left)).toBeLessThan(0.08);
      expect(after).toBeCloseTo(0);
    }
  });

  it('turns the cut onto its man for the moment of contact, all the way as it lands', () => {
    const man = new Vector3(0, 1.2, 1.2);
    const move = strike({
      anim: 'slash1', hitAt: 0.18, duration: 0.48, face: () => 0, gap: () => 0, stepSpeed: 8, cutsAt: () => man.clone(), onHit: () => {},
    });
    const drawn: number[] = [];
    for (let step = move.update(DT); !step.done; step = move.update(DT)) drawn.push(step.cut?.weight ?? 0);
    expect(drawn[0]).toBe(0);
    expect(drawn[Math.ceil(0.18 / DT) - 1]).toBeCloseTo(1, 1);
    expect(drawn.at(-1)).toBe(0);
  });

  it('follows its man until the blade lands, and stays on that spot after', () => {
    let z = 1.2;
    const move = strike({
      anim: 'slash1', hitAt: 0.18, duration: 0.48, face: () => 0, gap: () => 0, stepSpeed: 8,
      cutsAt: () => new Vector3(0, 1.2, z), onHit: () => { z = 3; },
    });
    const points: number[] = [];
    for (let step = move.update(DT); !step.done; step = move.update(DT)) if (step.cut) points.push(step.cut.at.z);
    expect(points.length).toBeGreaterThan(4);
    expect(new Set(points)).toEqual(new Set([1.2]));
  });

  it('runs in first at a man too far for one step', () => {
    const { left, at } = play(2, 0.12);
    expect(Math.abs(left)).toBeLessThan(0.15);
    expect(at).toBeGreaterThan(0.28);
  });
});

describe('driven', () => {
  it('covers its distance, fastest at first', () => {
    const move = driven('hitChest', 0, 0.5, 0.4);
    const speeds: number[] = [];
    for (let step = move.update(DT); ; step = move.update(DT)) {
      speeds.push(step.drive!.z);
      if (step.done) break;
    }
    expect(speeds.reduce((sum, v) => sum + v * DT, 0)).toBeCloseTo(0.5, 1);
    expect(speeds[0]).toBeGreaterThan(speeds[10]);
  });
});
