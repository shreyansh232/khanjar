import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CLIMB_ROUTES } from '../world/climbRoutes';
import { CLIMB } from './climb';
import { ClimbState } from './climbState';

const route = CLIMB_ROUTES.find((r) => r.buildingId === 'b11' && r.normal.x === 1 && r.z === -14.9)!;

/** Runs the climb with `up` held until it finishes or `seconds` pass; returns hops started. */
function climb(state: ClimbState, pos: Vector3, seconds: number): { hops: number; finished: boolean } {
  let hops = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const step = state.update(1 / 60, pos, { up: true, fast: false });
    if (step.restart) hops++;
    if (step.finished) return { hops, finished: true };
  }
  return { hops, finished: false };
}

describe('ClimbState', () => {
  it('grabs the route and hangs flush against the wall on its centre line', () => {
    const state = new ClimbState(0.3);
    const pos = new Vector3(-3.7, 0, -15.2);
    state.grab(route, pos);
    expect(pos.x).toBeCloseTo(-3.699, 2);
    expect(pos.z).toBe(-14.9);
    expect(state.update(1 / 60, pos, { up: false, fast: false }).anim).toBe('hang');
  });

  it('climbs hold by hold and mantles onto the roof', () => {
    const state = new ClimbState(0.3);
    const pos = new Vector3(-3.7, 0, -14.9);
    state.grab(route, pos);
    const { hops, finished } = climb(state, pos, 10);
    expect(finished).toBe(true);
    expect(hops).toBeGreaterThanOrEqual(5);
    expect(pos.y).toBe(7);
    expect(pos.x).toBeLessThan(-4);
  });

  it('pushes away from the wall when letting go, harder when jumping off', () => {
    const state = new ClimbState(0.3);
    state.grab(route, new Vector3(-3.7, 0, -14.9));
    expect(state.release(true).x).toBe(CLIMB.jumpOffSpeed);
    expect(state.canGrab()).toBe(false);
    state.tick(1);
    expect(state.canGrab()).toBe(true);
  });
});
