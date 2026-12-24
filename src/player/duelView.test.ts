import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Input } from '../core/input';
import { SpringArmCamera } from './camera';
import { DUEL_VIEW, type DuelFrame, DuelView } from './duelView';
import { wrapAngle } from './locomotion';

const DT = 1 / 60;
const FRAME: DuelFrame = { toward: 0, sinceLook: Infinity, turned: 0, steering: false, room: () => 1 };

/** Runs a duel for `seconds`; returns the yaw of the keys, and the fastest the picture turned, rad/s. */
function run(duel: DuelView, seconds: number, yaw: number, frame: Partial<DuelFrame> = {}): { yaw: number; fastest: number } {
  let fastest = 0;
  for (let t = 0; t < seconds; t += DT) {
    const before = yaw + duel.off;
    yaw = duel.update(DT, yaw, { ...FRAME, ...frame });
    fastest = Math.max(fastest, Math.abs(wrapAngle(yaw + duel.off - before)) / DT);
  }
  return { yaw, fastest };
}

describe('DuelView', () => {
  it('drifts aside until the guard stands beside him, on the side of his sword arm, and rests there', () => {
    const duel = new DuelView();
    const { yaw, fastest } = run(duel, 3, 0);
    expect(wrapAngle(0 - yaw - duel.off)).toBeGreaterThan(DUEL_VIEW.beside - 0.02);
    expect(fastest).toBeLessThanOrEqual(DUEL_VIEW.speed + 1e-6);
    expect(run(duel, 1, yaw).fastest).toBeLessThan(0.02);
  });

  it('leaves a held key its direction, and points free ones at the guard', () => {
    const duel = new DuelView();
    expect(run(duel, 3, 0.1, { steering: true }).yaw).toBeCloseTo(0.1, 9);
    expect(run(duel, DT, 0.1).yaw).toBeCloseTo(0);
  });

  it('goes to the other side when there is no room on that one, and looks over him when there is none at all', () => {
    const right = new DuelView();
    run(right, 3, 0, { room: (yaw) => (yaw < 0 ? 0.3 : 1) });
    expect(right.off).toBeGreaterThan(0.4);
    expect(right.over).toBe(1);
    const neither = new DuelView();
    run(neither, 3, 0, { room: () => 0.3 });
    expect(neither.off).toBe(0);
    expect(neither.raised).toBeCloseTo(DUEL_VIEW.raise, 1);
  });

  it('does not travel back behind the man when a dodge has carried the guard past', () => {
    const duel = new DuelView();
    let { yaw } = run(duel, 3, 0);
    const passed = yaw + duel.off - 0.3;
    ({ yaw } = run(duel, 2, yaw, { toward: passed }));
    expect(wrapAngle(passed - yaw - duel.off)).toBeLessThan(-0.5);
  });

  it('gives the view up the moment the mouse moves, without a jump of the picture', () => {
    const duel = new DuelView();
    const { yaw } = run(duel, 3, 0);
    const view = yaw + duel.off;
    const after = duel.update(DT, yaw, { ...FRAME, sinceLook: 0 });
    expect(duel.off).toBe(0);
    expect(after).toBeCloseTo(view);
    expect(run(duel, 1, after, { sinceLook: DUEL_VIEW.idle - 0.1 }).fastest).toBe(0);
  });

  it('settles behind him again after the duel, as slowly as it came', () => {
    const duel = new DuelView();
    const { yaw } = run(duel, 3, 0);
    const { yaw: after, fastest } = run(duel, 3, yaw, { toward: null, steering: true });
    expect(after).toBeCloseTo(yaw, 9);
    expect(duel.off).toBeCloseTo(0, 1);
    expect(fastest).toBeLessThanOrEqual(DUEL_VIEW.speed + 1e-6);
  });
});

describe('the camera in a duel', () => {
  const guard = { x: 0, z: 1.8 };
  const still = { mouseDelta: () => ({ x: 0, y: 0 }) } as unknown as Input;
  const settle = (threats: Array<{ x: number; z: number }>, walls: Box3[] = []): PerspectiveCamera => {
    const three = new PerspectiveCamera(60, 16 / 9);
    const cam = new SpringArmCamera(three, walls.map((box) => ({ box, climbable: false })), 0);
    for (let t = 0; t < 4; t += DT) {
      cam.look(still, DT);
      cam.update(DT, { feet: new Vector3(), running: false, fight: { lock: guard, threats } });
    }
    three.updateMatrixWorld();
    return three;
  };
  /** How far the sight line to the guard's chest passes from the axis of Arman's body, m. */
  const clearance = ({ position }: PerspectiveCamera): number => {
    const [x, z] = [guard.x - position.x, guard.z - position.z];
    return Math.abs(position.x * z - position.z * x) / Math.hypot(x, z);
  };

  it('shows one guard past him, over his left shoulder', () => {
    const lens = settle([guard]);
    expect(lens.position.x).toBeGreaterThan(1);
    expect(clearance(lens)).toBeGreaterThan(0.6);
  });

  it('stays behind him with two', () => {
    expect(settle([guard, { x: 1.5, z: 2 }]).position.x).toBeLessThan(0.3);
  });

  it('never goes into a wall beside him', () => {
    const wall = new Box3(new Vector3(0.9, 0, -9), new Vector3(9, 5, 9));
    const lens = settle([guard], [wall]);
    expect(wall.containsPoint(lens.position)).toBe(false);
    expect(lens.position.x).toBeLessThan(-1);
  });
});
