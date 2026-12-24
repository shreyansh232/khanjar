import { describe, expect, it } from 'vitest';
import { KillStreak } from './streak';
import { TimeWarp } from './timeWarp';
import { FEEL, PLAYER, STREAK } from './tuning';
import { Vitals } from './vitals';

describe('KillStreak', () => {
  const origin = { x: 0, z: 0 };
  const ahead = { x: 0, z: 3 };

  it('opens only with a counter-kill or a kill nobody saw coming', () => {
    for (const [how, opens] of [['counter', true], ['stealth', true], ['drop', true], ['strike', false], ['finisher', false]] as const) {
      const streak = new KillStreak();
      streak.onKill(how);
      expect(streak.canChain(origin, 0, ahead)).toBe(opens);
    }
  });

  it('reaches only men close by and in front', () => {
    const streak = new KillStreak();
    streak.onKill('counter');
    expect(streak.canChain(origin, 0, { x: 0, z: -3 })).toBe(false);
    expect(streak.canChain(origin, 0, { x: 0, z: STREAK.range + 1 })).toBe(false);
  });

  it('allows a set number of chained kills, then has to be earned again', () => {
    const streak = new KillStreak();
    streak.onKill('counter');
    for (let i = 0; i < STREAK.chained; i++) {
      expect(streak.active).toBe(true);
      streak.onKill('streak');
    }
    expect(streak.active).toBe(false);
    expect(streak.count).toBe(STREAK.chained + 1);
    streak.onKill('counter');
    expect(streak.active).toBe(true);
  });

  it('expires after the window and ends when broken', () => {
    const streak = new KillStreak();
    streak.onKill('counter');
    streak.tick(STREAK.window + 0.1);
    expect(streak.active).toBe(false);
    streak.onKill('counter');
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
  it('freezes for the hit-stop, lets the body start to fall, then plays the slow-motion beat, then runs normally', () => {
    const warp = new TimeWarp();
    warp.hitStop();
    warp.slowMo();
    expect(warp.factor).toBe(FEEL.hitStopScale);
    warp.tick(FEEL.hitStop + 0.001);
    expect(warp.factor).toBe(1);
    warp.tick(FEEL.slowMoAfter + 0.001);
    expect(warp.factor).toBe(FEEL.slowMoScale);
    warp.tick(FEEL.slowMo + 0.001);
    expect(warp.factor).toBe(1);
  });
});
