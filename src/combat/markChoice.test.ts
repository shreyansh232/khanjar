// The mark at arm's length is chosen like a man among the guards, and only for a press that would reach him.
import { Object3D, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext } from '../core/types';
import { Arena } from './arena';
import type { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { PlayerControl } from './playerControl';
import type { Ranged } from './ranged';

/** Arman faces +z with the mark a metre in front and a guard at two, one frame into a fight. */
function between() {
  const keys: string[] = [];
  const player = {
    position: new Vector3(), controlYaw: 0, yaw: 0, mode: 'ground', gait: 'idle',
    character: { root: new Object3D() }, perform: () => true,
  };
  const input = {
    moveAxes: () => ({ forward: 0, strafe: 0 }), wasPressed: (key: string) => keys.includes(key), isDown: (key: string) => keys.includes(key),
  };
  const ctx = { input, collision: new CollisionWorld(), scene: new Scene() } as unknown as GameContext;
  const arena = new Arena(player as never, {} as Effects, (v): v is Combatant => 'fighter' in (v ?? {}));
  const mark = { position: new Vector3(0, 0, 1), alive: true, kill: () => undefined };
  const guard = { id: 1, position: new Vector3(0.3, 0, 2), alive: true, fighter: { state: 'idle' } } as unknown as Combatant;
  arena.fighters = [guard];
  const ranged = { underFire: false, pickUp: () => false, tryThrow: () => false } as unknown as Ranged;
  const controls = new PlayerControl(ctx, arena, {} as Blows, ranged, () => [mark], () => [mark]);
  const frame = (...pressed: string[]): void => {
    keys.splice(0, keys.length, ...pressed);
    controls.choose(true);
    controls.update(1 / 60, true);
  };
  frame();
  return { arena, mark, guard, frame };
}

describe('the mark in a fight', () => {
  it('is meant at arm\'s length although a guard stands two metres off', () => {
    const { arena, mark } = between();
    expect(arena.markMeant).toBe(mark);
  });

  it('is not named with the block up, when the attack button counters a guard', () => {
    const { arena, guard, frame } = between();
    frame('KeyF');
    frame('KeyF');
    expect(arena.markMeant).toBeNull();
    expect(arena.lock).toBe(guard);
  });

  it('gives the ring up to the guard being shoved', () => {
    const { arena, guard, frame } = between();
    frame('KeyG');
    frame();
    expect(arena.markMeant).toBeNull();
    expect(arena.lock).toBe(guard);
  });
});
