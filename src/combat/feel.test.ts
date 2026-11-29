import { describe, expect, it } from 'vitest';
import { KillStreak } from './streak';
import { TimeWarp } from './timeWarp';
import { FEEL, PLAYER, STREAK } from './tuning';
import { Vitals } from './vitals';

describe('KillStreak', () => {
  const origin = { x: 0, z: 0 };
  it('chains onto someone close and in front within the window', () => {
    const streak = new KillStreak();
    expect(streak.canChain(origin, 0, { x: 0, z: 3 })).toBe(false);
    streak.onKill();
    expect(streak.canChain(origin, 0, { x: 0, z: 3 })).toBe(true);
    expect(streak.canChain(origin, 0, { x: 0, z: -3 })).toBe(false);
    expect(streak.canChain(origin, 0, { x: 0, z: STREAK.range + 1 })).toBe(false);
  });

  it('expires after the window and breaks on a hit', () => {
    const streak = new KillStreak();
    streak.onKill();
    streak.tick(STREAK.window + 0.1);
    expect(streak.active).toBe(false);
    streak.onKill();
    streak.onKill();
    expect(streak.count).toBe(2);
    streak.break();
    expect(streak.active).toBe(false);
    expect(streak.count).toBe(0);
  });
});

describe('Vitals', () => {
  it('takes damage down to zero and dies', () => {
    const v = new Vitals();
    expect(v.hurt(30)).toBe(PLAYER.maxHealth - 30);
    v.hurt(500);
    expect(v.dead).toBe(true);
    expect(v.health).toBe(0);
  });

  it('refills only when calm and after a delay', () => {
    const v = new Vitals();
    v.hurt(50);
    v.tick(PLAYER.regenDelay + 1, false);
    expect(v.health).toBe(50);
    v.tick(1, true);
    expect(v.health).toBeGreaterThan(50);
  });
});

describe('TimeWarp', () => {
  it('freezes for the hit-stop, then plays the slow-motion beat, then runs normally', () => {
    const warp = new TimeWarp();
    warp.hitStop();
    warp.slowMo();
    expect(warp.factor).toBe(FEEL.hitStopScale);
    warp.tick(FEEL.hitStop + 0.001);
    expect(warp.factor).toBe(FEEL.slowMoScale);
    warp.tick(FEEL.slowMo + 0.001);
    expect(warp.factor).toBe(1);
  });
});
