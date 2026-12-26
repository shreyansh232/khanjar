// A man with a blade in his fist cannot climb: from the moment he takes hold of stone it is put away, until he stands again.
import { Box3, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SHEATHED_HILT } from '../characters/props';
import { BLADE_IN_HAND, BLADE_IN_SASH, TALWAR_AT_HIP, TALWAR_IN_HAND } from '../characters/template';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext, Player, PlayerMode } from '../core/types';
import { createPlayer } from '../player/player';
import type { Victim } from './arena';
import { Combat } from './director';

/** Effects and blades are painted on canvases, which there are none of here. */
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: () => paint });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());

const DT = 1 / 60;

/** Arman on a roof, a man below him, and what shows in his hand and where his blades ride. */
function arman() {
  const root = new Object3D();
  const prop = (name: string, parent = root): Object3D => parent.add(Object.assign(new Object3D(), { name })).getObjectByName(name)!;
  const [inHand, inSash, talwar] = [prop(BLADE_IN_HAND), prop(BLADE_IN_SASH), prop(TALWAR_IN_HAND)];
  const hilt = prop(SHEATHED_HILT, prop(TALWAR_AT_HIP));
  const player = {
    position: new Vector3(0, 3, 0), controlYaw: 0, yaw: 0, mode: 'ground' as PlayerMode, clinging: false, gait: 'idle',
    onRoof: false, stance: null, character: { root },
    performLeapStrike: () => (player.mode = 'action') === 'action',
  };
  let pressed = '';
  const input = { moveAxes: () => ({ forward: 0, strafe: 0 }), wasPressed: (code: string) => code === pressed, isDown: () => false };
  const ctx = { input, scene: new Scene(), camera: new PerspectiveCamera(), collision: new CollisionWorld() } as unknown as GameContext;
  const below: Victim = { position: new Vector3(0, 0, 1.5), alive: true, kill: () => undefined };
  const combat = new Combat(ctx, player as unknown as Player,
    { combatants: [], victims: () => [below], kindOf: () => 'guard', onKill: () => undefined });
  /** One frame, then what shows. */
  const frame = (mode: PlayerMode, clinging = false, key = '') => {
    Object.assign(player, { mode, clinging });
    pressed = key;
    combat.update(DT, true);
    return { talwar: talwar.visible, scabbardFull: hilt.visible, khanjar: inHand.visible, sash: inSash.visible };
  };
  return { combat, frame };
}

const DRAWN = { talwar: true, scabbardFull: false, khanjar: false, sash: true };
const AWAY = { talwar: false, scabbardFull: true, khanjar: false, sash: true };

describe('a drawn talwar', () => {
  it('goes away on the wall and in the fall from it, and is out again once he stands', () => {
    const { combat, frame } = arman();
    expect(frame('ground', false, 'KeyQ')).toEqual(DRAWN);
    expect(frame('climb', true)).toEqual(AWAY);
    expect(frame('air')).toEqual(AWAY);
    expect(frame('ground')).toEqual(DRAWN);
    expect(combat.weapon).toBe('sword');
  });

  it('goes away when he pulls himself up with his hands, but not for a move with empty hands', () => {
    const { frame } = arman();
    frame('ground', false, 'KeyQ');
    expect(frame('action')).toEqual(DRAWN);
    expect(frame('action', true)).toEqual(AWAY);
    expect(frame('action')).toEqual(AWAY);
  });

  it('still shows in a blow struck on the way down', () => {
    const { frame } = arman();
    frame('ground', false, 'KeyQ');
    frame('climb', true);
    expect(frame('air', false, 'KeyE')).toEqual(DRAWN);
  });
});

describe('clinging', () => {
  /** A man of no weight of his own, running at a stack of goods 1.4 m high. */
  function runner() {
    const fake = <T extends object>(members: object): T =>
      new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) }) as T;
    const input = fake<Input>({
      moveAxes: () => ({ forward: 1, strafe: 0 }), isDown: (code: string) => code === 'ShiftLeft',
      wasPressed: () => false, mouseDelta: () => ({ x: 0, y: 0 }),
    });
    const collision = new CollisionWorld();
    collision.add(new Box3(new Vector3(-9, -1, -9), new Vector3(9, 0, 9)), false, 'ground');
    collision.add(new Box3(new Vector3(-1, 0, 2), new Vector3(1, 1.4, 4)), false, 'stall');
    const player = createPlayer({
      camera: new PerspectiveCamera(), scene: new Scene(), collision, input,
      characters: { create: () => fake<Character>({ root: new Object3D() }) },
    } as unknown as GameContext, new Vector3());
    player.teleport(0, 0, 0, 0);
    return player;
  }

  it('is so while his hands are on what he pulls himself onto, and not before or after', () => {
    const player = runner();
    const held: boolean[] = [];
    let highest = 0;
    for (let i = 0; i < 150; i++) {
      player.update(DT);
      held.push(player.clinging);
      highest = Math.max(highest, player.position.y);
    }
    expect(held[0]).toBe(false);
    expect(held.filter(Boolean).length).toBeGreaterThan(10);
    expect(held.at(-1)).toBe(false);
    expect(highest).toBeGreaterThan(1.3);
  });
});
