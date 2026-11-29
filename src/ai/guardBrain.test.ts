import { describe, expect, it } from 'vitest';
import { GUARD_TUNING, GuardBrain, type Perception } from './guardBrain';

const seen = (rate: number, playerDistance = 8): Perception => ({ rate, playerPos: { x: 1, z: 2 }, playerDistance });
const unseen = (playerDistance = 30): Perception => ({ rate: 0, playerPos: { x: 9, z: 9 }, playerDistance });

function run(brain: GuardBrain, p: Perception, seconds: number, dt = 0.1) {
  let last = brain.step(dt, p);
  for (let t = dt; t < seconds - 1e-9; t += dt) last = brain.step(dt, p);
  return last;
}

describe('GuardBrain', () => {
  it('patrols while the meter is low', () => {
    const brain = new GuardBrain();
    expect(brain.step(0.1, seen(1)).intent.kind).toBe('patrol');
  });

  it('becomes suspicious, then alerts and chases the last seen spot', () => {
    const brain = new GuardBrain();
    run(brain, seen(1), 0.4);
    expect(brain.state).toBe('suspicious');
    const out = run(brain, seen(1), 0.7);
    expect(brain.state).toBe('alert');
    expect(out.intent).toEqual({ kind: 'chase', at: { x: 1, z: 2 } });
  });

  it('cools back down to patrol when the player leaves view', () => {
    const brain = new GuardBrain();
    run(brain, seen(1), 0.5);
    run(brain, unseen(), 2);
    expect(brain.state).toBe('patrol');
  });

  it('catches only after holding the player long enough', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    expect(brain.step(0.3, seen(1, 1)).caught).toBe(false);
    expect(brain.step(0.3, seen(1, 1)).caught).toBe(true);
  });

  it('a player out of reach (e.g. on a roof) is never caught', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    expect(run(brain, seen(1, 5), 3).caught).toBe(false);
  });

  it('searches after losing sight, then returns to patrol', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 4, z: 4 });
    const out = run(brain, unseen(), GUARD_TUNING.loseSightSeconds + 0.1);
    expect(brain.state).toBe('search');
    expect(out.intent).toEqual({ kind: 'search', at: { x: 4, z: 4 } });
    run(brain, unseen(), GUARD_TUNING.searchSeconds + 0.1);
    expect(brain.state).toBe('patrol');
  });

  it('re-alerts quickly when spotting the player mid-search', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    run(brain, unseen(), GUARD_TUNING.loseSightSeconds + 0.1);
    run(brain, seen(1), 0.6);
    expect(brain.state).toBe('alert');
  });

  it('reset returns to a calm patrol', () => {
    const brain = new GuardBrain();
    brain.alert({ x: 0, z: 0 });
    brain.reset();
    expect([brain.state, brain.meter]).toEqual(['patrol', 0]);
  });
});
