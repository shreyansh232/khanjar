import { describe, expect, it } from 'vitest';
import { GROUND_CLIPS } from '../characters/motion/groundClips';
import type { AnimName } from '../core/types';
import type { PlayerFigure } from './figure';
import { type Ground, GroundMoves, momentAt } from './groundMoves';

const DT = 1 / 60;

function rig() {
  const figure = {
    showing: 'idle' as AnimName,
    time: 0,
    character: { stridePhase: 0.1, stepped: null as number | null, stepFrom(phase: number) { this.stepped = phase; } },
    show(anim: AnimName, time: number) { this.showing = anim; this.time = time; },
  };
  return { figure, moves: new GroundMoves(figure as unknown as PlayerFigure) };
}

const asked = (over: Partial<Ground>): Ground =>
  ({ speed: 0, moving: false, running: false, planting: false, heading: 0, off: 0, free: true, brake: 9, ...over });

/** Runs straight from standing until the start has handed him over to the stride. */
function setOff(moves: GroundMoves): void {
  moves.update(DT, asked({ speed: 0.3, moving: true, running: true }));
  for (let speed = 0.3; moves.update(DT, asked({ speed, moving: true, running: true })); speed = Math.min(4.8, speed + 0.3));
}

describe('momentAt', () => {
  it('reads a start by the way covered and a stop by the way left', () => {
    const { Start_Run: start, Stop_Run: stop } = GROUND_CLIPS;
    expect(momentAt(start, 0)).toBe(0);
    expect(momentAt(start, 99)).toBe(start.duration);
    expect(momentAt(start, 1)).toBeGreaterThan(momentAt(start, 0.5));
    expect(momentAt(stop, 99)).toBe(0);
    expect(momentAt(stop, 0.5)).toBeGreaterThan(momentAt(stop, 1));
    expect(momentAt(stop, 0)).toBeLessThan(stop.duration);
  });
});

describe('GroundMoves', () => {
  it('sets off from standing with the start, and hands him to the stride where it ends', () => {
    const { figure, moves } = rig();
    expect(moves.update(DT, asked({ speed: 0.3, moving: true, running: true }))).toBe(true);
    expect(figure.showing).toBe('startRun');
    for (let speed = 0.3; moves.update(DT, asked({ speed, moving: true, running: true })); speed = Math.min(4.8, speed + 0.3));
    expect(figure.character.stepped).toBe(GROUND_CLIPS.Start_Run.phase);
    expect(figure.time).toBeGreaterThan(0.9);
  });

  it('breaks a start off when he is turned from its line or taken by something else', () => {
    const { figure, moves } = rig();
    moves.update(DT, asked({ speed: 0.3, moving: true, running: true }));
    expect(moves.update(DT, asked({ speed: 1, moving: true, running: true, heading: 1 }))).toBe(false);
    moves.update(DT, null);
    moves.update(DT, asked({ speed: 0.3, moving: true, running: true }));
    expect(moves.update(DT, asked({ speed: 1, moving: true, running: true }))).toBe(true);
    figure.showing = 'slash1';
    expect(moves.update(DT, asked({ speed: 1, moving: true, running: true }))).toBe(false);
  });

  it('does not hold the first moment of a start against a wall', () => {
    const { figure, moves } = rig();
    const pushing = asked({ speed: 0, moving: true, running: true });
    expect(moves.update(DT, pushing)).toBe(false);

    // A step short of the wall he sets off, and gives it up once he is stopped; a moment at rest, turning back, is no wall.
    expect(moves.update(DT, asked({ speed: 0.3, moving: true, running: true }))).toBe(true);
    expect(moves.update(DT, pushing)).toBe(true);
    expect(moves.update(DT, asked({ speed: 0.6, moving: true, running: true }))).toBe(true);
    let shown = 0;
    while (moves.update(DT, pushing)) shown += DT;
    expect(shown).toBeLessThan(0.15);
    figure.showing = 'idle';
    expect(moves.update(DT, pushing)).toBe(false);
  });

  it('pulls up on the foot that is next to come down, and settles him', () => {
    const chosen = [0.1, 0.6].map((phase) => {
      const { figure, moves } = rig();
      figure.character.stridePhase = phase;
      setOff(moves);
      moves.update(DT, asked({ speed: 4.8, moving: true, running: true }));
      expect(moves.update(DT, asked({ speed: 4.7 }))).toBe(true);
      return figure.showing;
    });
    expect(chosen.sort()).toEqual(['stopRun', 'stopRunMirrored']);

    const { figure, moves } = rig();
    moves.update(DT, asked({ speed: 4.8, moving: true, running: true, off: 3 }));
    moves.update(DT, asked({ speed: 4.6 }));
    let seconds = 0;
    for (let speed = 4.6; moves.update(DT, asked({ speed })); speed = Math.max(0, speed - 9 * DT)) seconds += DT;
    expect(figure.time).toBeCloseTo(GROUND_CLIPS.Stop_Run.duration, 1);
    expect(seconds).toBeLessThan(1.2);
  });

  it('gives way at once to any key, and leaves a fight and a slow step alone', () => {
    const { moves } = rig();
    moves.update(DT, asked({ speed: 4.8, moving: true, running: true, off: 3 }));
    expect(moves.update(DT, asked({ speed: 4.6 }))).toBe(true);
    expect(moves.update(DT, asked({ speed: 4.4, moving: true }))).toBe(false);
    moves.update(DT, asked({ speed: 4.8, moving: true, off: 3 }));
    expect(moves.update(DT, asked({ speed: 4.6, free: false }))).toBe(false);
    moves.update(DT, asked({ speed: 0.8, moving: true }));
    expect(moves.update(DT, asked({ speed: 0.6 }))).toBe(false);
  });

  it('doubles back at a run by sitting into a stop, then drives off with the start once half way round', () => {
    const { figure, moves } = rig();
    setOff(moves);
    const back = { moving: true, running: true, brake: 19 };
    expect(moves.update(DT, asked({ ...back, speed: 4.8, planting: true, off: 3 }))).toBe(true);
    expect(figure.showing).toMatch(/^stopSprint/);
    expect(moves.update(DT, asked({ ...back, speed: 2.4, off: 2 }))).toBe(true);
    expect(figure.showing).toMatch(/^stopSprint/);
    expect(figure.time).toBeLessThanOrEqual(momentAt(GROUND_CLIPS.Stop_Sprint, 0.45));
    expect(moves.update(DT, asked({ ...back, speed: 2.4, off: 1, heading: 2.1 }))).toBe(true);
    expect(figure.showing).toBe('startRun');
    expect(figure.time).toBeGreaterThan(0.2);
    // Still coming round and still losing the old speed: the start stays with him.
    expect(moves.update(DT, asked({ ...back, speed: 1.2, off: 0.2, heading: 2.9 }))).toBe(true);
    expect(moves.update(DT, asked({ ...back, speed: 2.4, heading: 3.1 }))).toBe(true);
    expect(moves.update(DT, asked({ ...back, speed: 2.6, off: 1.5, heading: 3.1 }))).toBe(false);
  });
});
