import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Bystander } from '../ai/bystander';
import { Target } from '../ai/target';
import { CollisionWorld } from '../core/collision';
import { readPad } from '../core/gamepad';
import type { GameContext, Player, PlayerAction } from '../core/types';
import { FORT_PLAN } from '../world/fortPlan';
import { Double, HELD_KEYS } from './double';
import { STRIKE_RANGE } from './rules';

// The bones it bends are the browser's business.
vi.mock('./holdBodies', () => ({ HoldBodies: class { pose(): void {} } }));

const STEP = 1 / 60;
const character = () => ({
  root: new Object3D(), play: () => undefined, matchSpeed: () => undefined, standOn: () => undefined,
  onFootfall: () => undefined, update: () => undefined, setLimbTargets: () => undefined,
});

function stage() {
  const ctx = {
    collision: new CollisionWorld(), camera: new PerspectiveCamera(), scene: { add: () => undefined }, characters: { create: character },
  } as unknown as GameContext;
  let action: PlayerAction | null = null;
  const player = {
    position: new Vector3(), mode: 'ground', character: character(),
    perform: (next: PlayerAction) => { action = next; return true; },
  };
  const mukund = new Target(ctx, [FORT_PLAN.hall.seat], FORT_PLAN.targetRefuge, new Set(), 0);
  const double = new Double({
    ctx, player: player as unknown as Player, guards: [], free: () => true, munshi: { repost: () => undefined } as unknown as Bystander,
    slay: () => undefined, toast: () => undefined, mukund, letter: () => false, done: new Set(),
  });
  const take = double.interactions[0];
  const at = double.nathu.position;
  const behind = { x: at.x, y: 0, z: at.z - 1.2 };
  /** A frame: his action, if it is still the one he is in, then the mission. */
  const frame = (kept = true): void => {
    if (kept) action?.update(STEP);
    double.update(STEP, false);
  };
  const run = (seconds: number, kept = true): void => { for (let t = 0; t < seconds; t += STEP) frame(kept); };
  return { double, mukund, player, take, behind, frame, run };
}

describe('the man at the desk', () => {
  it('can be taken only while Mukund lives', () => {
    const { take, behind, mukund } = stage();
    expect(take.available(behind)).toBe(true);
    mukund.kill();
    expect(take.available(behind)).toBe(false);
  });

  it('can be taken from behind and from the side, farther off than a strike reaches, but not to his face', () => {
    const { double, take } = stage();
    const { x, z } = double.nathu.position;
    const yaw = double.nathu.character.root.rotation.y;
    const at = (turn: number) => ({ x: x + Math.sin(yaw + turn) * 1.8, y: 0, z: z + Math.cos(yaw + turn) * 1.8 });
    expect([0, 0.5, 0.8, Math.PI / 2, -Math.PI / 2, Math.PI].map((turn) => take.available(at(turn)))).toEqual([false, false, true, true, true, true]);
    expect(take.reach).toBeGreaterThan(STRIKE_RANGE);
  });

  it('is let go, telling where the other sits, as soon as a blow takes Arman out of the hold', () => {
    const { double, take, run, frame } = stage();
    take.perform();
    run(2);
    expect(double.holding).toBe(true);
    frame(false);
    expect(double.holding).toBe(false);
    expect(double.deskDone).toBe(true);
    run(0.5);
    expect(double.saying?.text).toContain('In the great hall');
  });

  it('is mourned without a word of where to go once there is nobody to find', () => {
    const lines = (dead: boolean): number => {
      const { double, mukund, run } = stage();
      if (dead) mukund.kill();
      double.struck();
      const said = new Set<string>();
      for (let t = 0; t < 14; t++) {
        run(1);
        if (double.saying) said.add(double.saying.text);
      }
      return said.size;
    };
    expect(lines(false)).toBe(2);
    expect(lines(true)).toBe(1);
  });

  it('knows the hall only with Mukund in it, and keeps that through a death', () => {
    const { double, mukund, player, run } = stage();
    mukund.present = false;
    player.position.set(FORT_PLAN.hall.seat[0], 0, FORT_PLAN.hall.seat[1] - 2);
    run(0.1);
    expect(double.snapshot().hallEntered).toBe(false);
    mukund.present = true;
    run(0.1);
    const kept = double.snapshot();
    expect(kept).toEqual({ deskDone: false, nathuDead: false, hallEntered: true });
    double.reset();
    expect(double.mark.position).toBe(double.nathu.position);
    double.restore(kept);
    expect(double.mark.position).toBe(mukund.position);
  });

  it('holds every key and button that would have Arman do something else', () => {
    const all = readPad(Array.from({ length: 16 }, () => ({ pressed: true, value: 1 })), [0, 0, 0, 0]).held;
    const stays = ['ShiftLeft', 'KeyR', 'Enter', 'KeyP', 'PadUp', 'PadDown', 'PadLeft', 'PadRight'];
    for (const code of [...all, 'Mouse0', 'Mouse2'].filter((c) => !stays.includes(c))) expect(HELD_KEYS, code).toContain(code);
  });
});
