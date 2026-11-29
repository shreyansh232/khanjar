import { describe, expect, it } from 'vitest';
import { CALM_SECONDS, Flight } from './flee';

const threat = { x: 0, z: -30 };

describe('Flight', () => {
  it('starts fleeing to the end farthest from the threat when a chase is seen', () => {
    const f = new Flight();
    f.update(0.1, false, true, threat);
    expect(f.goal).toEqual({ x: 0, z: 39 });
  });

  it('picks a new end when he arrives and the chase is still in view', () => {
    const f = new Flight();
    f.update(0.1, false, true, threat);
    f.update(0.1, true, true, { x: 0, z: 36 });
    expect(f.goal).toEqual({ x: 0, z: -39 });
  });

  it('calms down after a quiet spell at the flee point (goal cleared)', () => {
    const f = new Flight();
    f.update(0.1, false, true, threat);
    f.update(CALM_SECONDS - 0.5, true, false, threat);
    expect(f.goal).not.toBeNull();
    f.update(1, true, false, threat);
    expect(f.goal).toBeNull();
  });

  it('a glimpse of the chase restarts the calm timer', () => {
    const f = new Flight();
    f.update(0.1, false, true, threat);
    f.update(CALM_SECONDS - 0.5, true, false, threat);
    f.update(0.1, false, true, threat);
    f.update(1, true, false, threat);
    expect(f.goal).not.toBeNull();
  });
});
