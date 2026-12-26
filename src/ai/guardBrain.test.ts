import { describe, expect, it } from 'vitest';
import { MOVE } from '../player/locomotion';
import { GUARD_TUNING, GuardBrain, type Perception } from './guardBrain';
import { sightRamp } from './detection';

const seen = (rate: number): Perception => ({ rate, playerPos: { x: 1, z: 2 } });
const unseen = (): Perception => ({ rate: 0, playerPos: { x: 9, z: 9 } });

function run(brain: GuardBrain, p: Perception, seconds: number, dt = 0.1) {
  const changes: string[] = [];
  let last = brain.step(dt, p);
  if (last.change) changes.push(last.change);
  for (let t = dt; t < seconds - 1e-9; t += dt) {
    last = brain.step(dt, p);
    if (last.change) changes.push(last.change);
  }
  return { ...last, changes };
}

describe('GuardBrain', () => {
  it('patrols while the meter is low', () => {
    const brain = new GuardBrain();
    expect(brain.step(0.1, seen(1)).intent.kind).toBe('patrol');
  });

  it('becomes suspicious, then alerts (once, as "spotted") and chases the last seen spot', () => {
    const brain = new GuardBrain();
    run(brain, seen(1), 0.4);
    expect(brain.state).toBe('suspicious');
    const out = run(brain, seen(1), 0.9);
    expect(brain.state).toBe('alert');
    expect(out.intent).toEqual({ kind: 'chase', at: { x: 1, z: 2 } });
    expect(out.changes).toEqual(['spotted']);
  });

  it('cools back down to patrol when the player leaves view', () => {
    const brain = new GuardBrain();
    run(brain, seen(1), 0.5);
    run(brain, unseen(), 2);
    expect(brain.state).toBe('patrol');
  });

  it('loses the trail after about five seconds out of sight, then searches and returns to patrol', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 4, z: 4 });
    expect(run(brain, unseen(), 4.5).intent.kind).toBe('chase');
    const out = run(brain, unseen(), 0.6);
    expect(brain.state).toBe('search');
    expect(out.changes).toEqual(['lostTrail']);
    expect(out.intent).toEqual({ kind: 'search', at: { x: 4, z: 4 } });
    run(brain, unseen(), GUARD_TUNING.searchSeconds + 0.1);
    expect(brain.state).toBe('patrol');
  });

  it('keeps chasing while the player stays in sight', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    run(brain, seen(1), 10);
    expect(brain.state).toBe('alert');
  });

  it('re-alerts quickly when spotting the player mid-search', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    run(brain, unseen(), GUARD_TUNING.loseSightSeconds + 0.1);
    run(brain, seen(1), 0.6);
    expect(brain.state).toBe('alert');
  });

  it('chases slower than the player runs, so a chase can be outrun', () => {
    expect(GUARD_TUNING.chaseSpeed).toBeLessThan(MOVE.runSpeed);
    // A sprint gains 1.2 to 1.8 m on him every second: enough to escape, not at once.
    expect(MOVE.sprintSpeed - GUARD_TUNING.chaseSpeed).toBeGreaterThan(1.2);
    expect(MOVE.sprintSpeed - GUARD_TUNING.chaseSpeed).toBeLessThan(1.8);
  });

  it('has word of the player after seeing him, none when it only searches round a body', () => {
    const brain = new GuardBrain();
    brain.search({ x: 4, z: 4 }, 5);
    expect(brain.knowsHim).toBe(false);
    run(brain, seen(2), 1);
    expect(brain.knowsHim).toBe(true);
    run(brain, seen(0), 6);
    expect(brain.state).toBe('search');
    expect(brain.knowsHim).toBe(true);
    expect(brain.sinceSeen).toBeGreaterThan(5);
  });

  it('reset returns to a calm patrol', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    brain.reset();
    expect(brain.state).toBe('patrol');
    expect(brain.meter).toBe(0);
  });
});

describe('sightRamp', () => {
  it('starts gentle, reaches full strength after a few seconds, and has no grace up close', () => {
    expect(sightRamp(0, 12)).toBeCloseTo(0.3);
    expect(sightRamp(1.25, 12)).toBeGreaterThan(0.3);
    expect(sightRamp(2.5, 12)).toBe(1);
    expect(sightRamp(9, 12)).toBe(1);
    expect(sightRamp(0, 3)).toBe(1);
  });
});
