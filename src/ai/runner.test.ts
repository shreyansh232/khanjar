import { describe, expect, it } from 'vitest';
import { MOVE } from '../player/locomotion';
import { RUNNER, Runner, type Leg, type RunnerEvent } from './runner';

const DT = 1 / 60;
const straight: readonly Leg[] = [{ to: [200, 0, 0] }];
/** A roof, a gap, a roof a metre higher. */
const gap: readonly Leg[] = [{ to: [5, 7, 0] }, { to: [8, 8, 0], by: 'leap' }, { to: [20, 8, 0] }];
const wall: readonly Leg[] = [{ to: [2, 0, 0] }, { to: [4, 0, 0], by: 'vault', over: { near: 0.9, far: 1.2, top: 0.95 } }];

const run = (runner: Runner, seconds: number, behind: number) => {
  const events: RunnerEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    const event = runner.step(DT, behind);
    if (event) events.push(event);
  }
  return events;
};

describe('the runner’s way back', () => {
  const road: readonly Leg[] = [...gap, { to: [22, 8, 0], by: 'vault', over: { near: 0.9, far: 1.2, top: 0.95 } }, { to: [30, 8, 0] }];
  const back = (seconds: number) => {
    const runner = new Runner(road, [0, 7, 0]);
    run(runner, seconds, 10);
    return runner.wayBack();
  };

  it('takes him over the same wall and gap to where he began', () => {
    const home = back(5);
    const moves = new Set<string>();
    for (let t = 0; t < 12; t += DT) {
      home.step(DT, Infinity);
      moves.add(home.move);
    }
    expect(moves).toContain('vault');
    expect(moves).toContain('leap');
    expect(home.move).toBe('there');
    expect([home.position.x, home.position.y, home.position.z]).toEqual([0, 7, 0]);
  });

  it('stops short of a drop he came down and cannot jump up again', () => {
    const runner = new Runner([{ to: [5, 7, 0] }, { to: [8, 0, 0], by: 'leap' }, { to: [20, 0, 0] }], [0, 7, 0]);
    run(runner, 3, 10);
    const home = runner.wayBack();
    run(home, 8, Infinity);
    expect([home.move, home.position.x, home.position.y]).toEqual(['there', 8, 0]);
  });
});

describe('the runner’s pace', () => {
  const after = (behind: number, seconds = 4) => {
    const runner = new Runner(straight, [0, 0, 0]);
    run(runner, seconds, behind);
    return runner.covered;
  };

  it('is steady while his man is near, eases when far ahead, and all but stops further still', () => {
    expect(after(10)).toBeCloseTo(RUNNER.pace * 4, 1);
    expect(after(RUNNER.farAhead + 1)).toBeCloseTo(RUNNER.slow * 4, 1);
    expect(after(RUNNER.spentAhead + 1)).toBeCloseTo(RUNNER.spent * 4, 1);
  });

  it('goes on his way once he has shaken his man off', () => {
    expect(after(RUNNER.lostAhead + 1)).toBeCloseTo(RUNNER.slow * 4, 1);
  });

  it('is never as quick again once he has had to get his breath, but not for a man slow to start', () => {
    const fresh = new Runner(straight, [0, 0, 0]);
    run(fresh, 1, RUNNER.spentAhead + 1);
    run(fresh, 1, 10);
    expect(fresh.covered).toBeCloseTo(RUNNER.spent + RUNNER.pace, 1);
    const runner = new Runner(straight, [0, 0, 0]);
    run(runner, RUNNER.fresh / RUNNER.pace + 1, 10);
    run(runner, 1, RUNNER.spentAhead + 1);
    const then = runner.covered;
    run(runner, 4, 10);
    expect(runner.covered - then).toBeCloseTo(RUNNER.slow * 4, 1);
    runner.reset();
    run(runner, 4, 10);
    expect(runner.covered).toBeCloseTo(RUNNER.pace * 4, 1);
  });

  it('is never slow enough for a man who walks', () => {
    expect(RUNNER.spent).toBeGreaterThan(MOVE.walkSpeed);
  });

  it('quickens once, for a moment, when he is first nearly caught', () => {
    const runner = new Runner(straight, [0, 0, 0]);
    run(runner, RUNNER.burstSeconds, 3);
    expect(runner.covered).toBeCloseTo(RUNNER.burst * RUNNER.burstSeconds, 0);
    const then = runner.covered;
    run(runner, 4, 3);
    expect(runner.covered - then).toBeCloseTo(RUNNER.pace * 4, 0);
  });
});

describe('the runner’s road', () => {
  it('leaps from one roof to the next, over the gap, and lands where the road says', () => {
    const runner = new Runner(gap, [0, 7, 0]);
    let highest = 0;
    while (runner.position.x < 8) {
      runner.step(DT, 10);
      highest = Math.max(highest, runner.position.y);
    }
    expect(highest).toBeGreaterThan(8.3);
    expect(runner.position.y).toBeCloseTo(8, 5);
    expect(runner.airborne).toBe(false);
  });

  it('goes over a wall higher than it stands', () => {
    const runner = new Runner(wall, [0, 0, 0]);
    let overIt = 0;
    while (runner.move !== 'there') {
      runner.step(DT, 10);
      if (runner.position.x > 2.9 && runner.position.x < 3.2) overIt = Math.max(overIt, runner.position.y);
    }
    expect(overIt).toBeGreaterThan(0.3);
    expect(runner.vaultAnim).toBe('vaultHandR');
    expect(runner.position.y).toBeCloseTo(0, 5);
  });

  it('stumbles at the edge when he is far ahead, and only then', () => {
    const near = new Runner(gap, [0, 7, 0]);
    expect(run(near, 6, 10)).not.toContain('stumbled');
    const far = new Runner(gap, [0, 7, 0]);
    expect(run(far, 16, 30).filter((e) => e === 'stumbled')).toHaveLength(1);
    expect(far.move).toBe('there');
  });

  it('stands longer at an edge to get his breath than to look back', () => {
    const stood = (behind: number) => {
      const runner = new Runner(gap, [0, 7, 0]);
      while (runner.move !== 'stumble') runner.step(DT, behind);
      let seconds = 0;
      for (; runner.move === 'stumble'; seconds += DT) runner.step(DT, behind);
      return seconds;
    };
    expect(stood(RUNNER.farAhead + 1)).toBeCloseTo(RUNNER.stumble, 1);
    expect(stood(RUNNER.spentAhead + 1)).toBeCloseTo(RUNNER.breather, 1);
  });

  it('rolls out of a long drop', () => {
    const runner = new Runner([{ to: [3, 0, 0], by: 'leap' }, { to: [12, 0, 0] }], [0, 6.5, 0]);
    while (runner.airborne) runner.step(DT, 10);
    expect(runner.impact).toBeGreaterThan(14);
    runner.step(DT, 10);
    expect(runner.move).toBe('roll');
  });

  it('ends at the far end, and begins again when put back', () => {
    const runner = new Runner(gap, [0, 7, 0]);
    expect(run(runner, 8, 10).at(-1)).toBe('arrived');
    expect(runner.position).toEqual({ x: 20, y: 8, z: 0 });
    runner.reset();
    expect(runner.position).toEqual({ x: 0, y: 7, z: 0 });
    expect(runner.move).toBe('run');
  });
});
