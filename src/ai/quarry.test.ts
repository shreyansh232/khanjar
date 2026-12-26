import { describe, expect, it } from 'vitest';
import type { P2 } from './geometry';
import { Quarry, QUARRY, type QuarryEvent, type Road, type Senses } from './quarry';

/** North along x = 0: a corner to look back from, a stop, and the end. */
const ROAD: Road = {
  waypoints: [{ at: [0, 0], heeds: 'anyone' }, { at: [0, 10], look: true }, { at: [0, 20], stop: 1.5 }, { at: [0, 30] }],
  doorways: [[3, 5], [3, 18]],
  endFacing: -1,
};
const DT = 0.05;

function tail(road: Road = ROAD) {
  const quarry = new Quarry(road);
  const at: P2 = { x: 0, z: 0 };
  const events: QuarryEvent[] = [];
  const unseen: Omit<Senses, 'at'> = { seen: false, rate: 0, distance: 8, bearing: 2, behind: false, inView: true };
  /** Runs for `seconds` or until `until`, his body going where it is told. */
  const run = (seconds: number, senses: Partial<Senses> = {}, until?: () => boolean): number => {
    for (let t = 0; t < seconds; t += DT) {
      if (until?.()) return t;
      const event = quarry.step(DT, { ...unseen, ...senses, at });
      if (event) events.push(event);
      const { goal, speed } = quarry.orders;
      if (!goal) continue;
      const far = Math.hypot(goal.x - at.x, goal.z - at.z);
      const step = Math.min(far, speed * DT);
      if (far > 0) {
        at.x += ((goal.x - at.x) / far) * step;
        at.z += ((goal.z - at.z) / far) * step;
      }
    }
    return seconds;
  };
  const seen: Partial<Senses> = { seen: true, rate: 0.5 };
  return { quarry, at, events, run, seen };
}

describe('the man who is followed', () => {
  it('waits to be pointed out, then lingers, minding nobody', () => {
    const { quarry, at, run, seen } = tail();
    run(5, seen);
    expect(quarry.marked).toBe(false);
    expect(quarry.doubt).toBe(0);
    quarry.mark();
    run(QUARRY.setOffSeconds - 0.2, seen);
    expect([quarry.doubt, at.z]).toEqual([0, 0]);
    run(2);
    expect(at.z).toBeGreaterThan(1);
  });

  describe('setting out from where he was pointed out', () => {
    /** A crossing at 10 m, a stop at 20 m: whoever listened for him stands near the first. */
    const FROM_THE_CROSSING: Road = {
      ...ROAD,
      waypoints: [{ at: [0, 0] }, { at: [0, 10], heeds: 'behind' }, { at: [0, 20], stop: 0, heeds: 'anyone' }, { at: [0, 30] }],
    };

    it('minds nobody until he is past the crossing and the man is at his back', () => {
      const { quarry, at, run, seen } = tail(FROM_THE_CROSSING);
      quarry.mark();
      run(60, seen, () => at.z > 9);
      expect(quarry.doubt).toBe(0);
      run(3, seen);
      expect([quarry.doubt, at.z > 10]).toEqual([0, true]);
      run(DT, { behind: true });
      run(1, seen);
      expect(quarry.doubt).toBeGreaterThan(0);
    });

    it('minds anyone he sees once he has left his first stop', () => {
      const { quarry, at, run, seen } = tail(FROM_THE_CROSSING);
      quarry.mark();
      run(60, {}, () => at.z > 21);
      run(1, seen);
      expect(quarry.doubt).toBeGreaterThan(0);
    });

    it('remembers as much when he is put back on his road', () => {
      const { quarry, run, seen } = tail(FROM_THE_CROSSING);
      quarry.restore(2, 'walking');
      run(1, seen);
      expect(quarry.doubt).toBe(0);
      quarry.restore(3, 'walking');
      run(1, seen);
      expect(quarry.doubt).toBeGreaterThan(0);
    });
  });

  it('counts the stops he has come to', () => {
    const { quarry, run } = tail();
    quarry.mark();
    expect(quarry.stopsMade).toBe(0);
    run(60, {}, () => quarry.mode === 'stopped');
    expect(quarry.stopsMade).toBe(1);
    run(60, {}, () => quarry.mode === 'arrived');
    expect(quarry.stopsMade).toBe(1);
  });

  it('lifts his head and slows before he looks back along his road', () => {
    const { quarry, at, run } = tail();
    quarry.mark();
    run(60, {}, () => quarry.mode === 'warning');
    run(DT);
    expect(quarry.orders).toMatchObject({ headUp: true, speed: QUARRY.slowed });
    const from = at.z;
    expect(run(2, {}, () => quarry.mode === 'looking')).toBeCloseTo(QUARRY.warnSeconds - DT, 1);
    expect(at.z - from).toBeLessThan(0.5);
    run(DT);
    expect(quarry.orders.goal).toBeNull();
    // North was the way he came from the start, so back is south.
    expect(Math.abs(quarry.orders.face!)).toBeCloseTo(Math.PI);
  });

  it('stands at a stop, and arrives in the end', () => {
    const { quarry, at, events, run } = tail();
    quarry.mark();
    run(60, {}, () => quarry.mode === 'stopped');
    expect(at.z).toBeCloseTo(20, 0);
    expect(run(20, {}, () => quarry.mode !== 'stopped')).toBeCloseTo(QUARRY.stopSeconds, 0);
    run(30);
    expect([quarry.mode, quarry.orders.face, events]).toEqual(['arrived', -1, ['arrived']]);
  });

  it('steps into the nearest doorway once sure, and comes out when nobody is to be seen', () => {
    const { quarry, at, events, run, seen } = tail();
    quarry.mark();
    run(10);
    run(5, seen, () => quarry.mode === 'aside');
    expect(events).toEqual(['doubted']);
    run(QUARRY.asideSeconds + 10, seen);
    expect([quarry.mode, at.x, at.z]).toEqual(['aside', expect.closeTo(3, 0), expect.closeTo(5, 0)]);
    run(QUARRY.clearSeconds + 0.2);
    expect(quarry.mode).toBe('walking');
    expect(quarry.doubt).toBeLessThanOrEqual(QUARRY.stillWary);
    expect(events).toEqual(['doubted']);
  });

  it('gets off the road when blows are struck, but not before he is out on it', () => {
    const { quarry, at, run } = tail();
    quarry.startle(at);
    expect(quarry.mode).toBe('waiting');
    quarry.mark();
    run(10);
    quarry.startle(at);
    expect(quarry.mode).toBe('aside');
  });

  it('forgets a glimpse', () => {
    const { quarry, run, seen } = tail();
    quarry.mark();
    run(10);
    run(1, seen);
    expect(quarry.doubt).toBeGreaterThan(0);
    run(3);
    expect(quarry.doubt).toBe(0);
  });

  it('is lost by whoever falls far behind, and waits for him at his next stop', () => {
    const { quarry, at, events, run } = tail();
    const gone = { distance: QUARRY.lostBeyond + 1, inView: false };
    quarry.mark();
    run(10);
    run(QUARRY.lostSeconds - 1, gone);
    expect(events).toEqual([]);
    run(2, gone);
    expect([events, quarry.lost, quarry.nextStop]).toEqual([['lost'], true, [0, 20]]);
    run(40, gone);
    expect([quarry.mode, quarry.lost]).toEqual(['stopped', true]);
    expect(at.z).toBeCloseTo(20, 0);
    run(1, { distance: 20 });
    expect([quarry.mode, quarry.lost]).toEqual(['walking', false]);
  });

  it('is not to be lost any more once he is where he was bound', () => {
    const { quarry, at, events, run, seen } = tail();
    quarry.mark();
    run(60, {}, () => quarry.mode === 'arrived');
    quarry.startle(at);
    run(QUARRY.lostSeconds + 2, { ...seen, rate: 0, distance: QUARRY.lostBeyond + 1, inView: false });
    expect(events).toEqual(['arrived']);
    expect(quarry.lost).toBe(false);
  });

  it('gives up a corner that something keeps him from', () => {
    const quarry = new Quarry(ROAD);
    quarry.mark();
    for (let t = 0; t < QUARRY.setOffSeconds + QUARRY.stuckSeconds + 1; t += DT) {
      quarry.step(DT, { at: { x: 0, z: 4 }, seen: false, rate: 0, distance: 8, bearing: 0, behind: false, inView: true });
    }
    expect(quarry.leg).toBeGreaterThan(1);
  });

  it('can be put back where he was', () => {
    const { quarry, run } = tail();
    quarry.restore(3, 'stopped');
    expect([quarry.mode, quarry.leg, quarry.marked]).toEqual(['walking', 3, true]);
    quarry.reset();
    run(2);
    expect([quarry.mode, quarry.leg, quarry.marked]).toEqual(['waiting', 1, false]);
  });
});
