// The mark at arm's length is chosen like a man among the guards, and only for a press that would reach him.
import { Object3D, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, PlayerAction } from '../core/types';
import { Arena, type Victim } from './arena';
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

/** 0.85 m off, 50 degrees to the side; and 1 m off, 70 degrees to the side. */
const CLERK_ASIDE: [number, number] = [0.65, 0.55];
const MARK_ASIDE: [number, number] = [0.94, 0.34];

/** One press of E outside a fight, Arman at the origin facing +z. Who the blade lands on, and who was named before it. */
function pressE({ mark, clerk, guard, pushing = false }: Partial<Record<'mark' | 'clerk' | 'guard', [number, number]>> & { pushing?: boolean }) {
  const names = new Map<unknown, string>();
  const person = (name: string, at: [number, number] | undefined, extra: object = {}): Victim[] => {
    if (!at) return [];
    const man = { position: new Vector3(at[0], 0, at[1]), alive: true, kill: () => undefined, ...extra };
    names.set(man, name);
    return [man];
  };
  const marks = person('mark', mark);
  const living = [...marks, ...person('clerk', clerk, { bystander: true }), ...person('guard', guard)];
  let action: PlayerAction | null = null;
  const player = {
    position: new Vector3(), controlYaw: 0, yaw: 0, mode: 'ground', gait: 'idle', onRoof: false,
    character: { root: new Object3D() }, perform: (next: PlayerAction) => ((action = next), true),
  };
  const keys: string[] = [];
  const input = {
    moveAxes: () => ({ forward: pushing ? 1 : 0, strafe: 0 }),
    wasPressed: (key: string) => keys.includes(key), isDown: () => false,
  };
  const ctx = { input, collision: new CollisionWorld(), scene: new Scene() } as unknown as GameContext;
  const arena = new Arena(player as never, {} as Effects, (_): _ is Combatant => false);
  let struck: string | null = null;
  const blows = { playerStrike: (who: Victim) => (struck = names.get(who) ?? null) } as unknown as Blows;
  const ranged = { underFire: false, pickUp: () => false } as unknown as Ranged;
  const controls = new PlayerControl(ctx, arena, blows, ranged, () => living, () => marks);
  controls.choose(false);
  const named = names.get(arena.atHand) ?? null;
  keys.push('KeyE');
  controls.update(1 / 60, false);
  (action as PlayerAction | null)?.update(1);
  return { struck, named };
}

const both = (who: string | null) => ({ struck: who, named: who });

describe('the mark outside a fight', () => {
  it('is struck before a passer-by who stands a little nearer, off to the side', () => {
    expect(pressE({ mark: [0, 1], clerk: CLERK_ASIDE })).toEqual(both('mark'));
  });

  it('gives way to the passer-by a player has clearly turned to', () => {
    expect(pressE({ mark: [0, -1], clerk: [0, 0.85] })).toEqual(both('clerk'));
    expect(pressE({ mark: MARK_ASIDE, clerk: [0, 0.85] })).toEqual(both('clerk'));
    expect(pressE({ mark: MARK_ASIDE, clerk: [0, 0.85], pushing: true })).toEqual(both('clerk'));
  });

  it('is weighed against a guard by the score of a fight', () => {
    expect(pressE({ mark: [0, 1.7], guard: [0, 0.8] })).toEqual(both('guard'));
    expect(pressE({ mark: [0, 1], guard: [1.2, 0] })).toEqual(both('mark'));
  });

  it('is struck with nobody else ahead, even from the side', () => {
    expect(pressE({ mark: MARK_ASIDE })).toEqual(both('mark'));
  });
});

describe('a strike outside a fight with no mark there', () => {
  it('takes a passer-by only close in front', () => {
    expect(pressE({ clerk: [0, 1.2] })).toEqual(both('clerk'));
    expect(pressE({ clerk: [0, 1.6] })).toEqual(both(null));
    expect(pressE({ clerk: [0, -1] })).toEqual(both(null));
  });

  it('still turns on a guard behind, and says so beforehand', () => {
    expect(pressE({ guard: [0, -1] })).toEqual(both('guard'));
  });
});
