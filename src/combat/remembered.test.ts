// An attack pressed while he cannot strike: it waits for him, once and not for long, and does not outlive him.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { Combat } from './director';
import { COMBO, MOVES } from './tuning';

const FRAME = 1 / 60;
/** Into a fall this long he is no longer taken to be on the ground, s. */
const IN_THE_AIR = 0.2;
const NOTHING = (): undefined => undefined;
let swings = 0;
let off = NOTHING as () => void;

/** Effects and blades are painted on canvases, which there are none of here. */
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: () => paint });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  swings = 0;
  off = events.on('swing', () => { swings++; });
});
afterEach(() => off());

/** Arman alone on open ground, and keys that go down and up between two frames. */
function alone() {
  const pressed = new Set<string>();
  const input = {
    moveAxes: () => ({ forward: 0, strafe: 0 }), mouseDelta: () => ({ x: 0, y: 0 }), isDown: () => false,
    wasPressed: (code: string) => pressed.has(code),
  };
  const character = new Proxy({ root: new Object3D() }, { get: (target, key) => Reflect.get(target, key) ?? NOTHING });
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision: new CollisionWorld(), input,
    characters: { create: () => character as unknown as Character },
  } as unknown as GameContext;
  const player = createPlayer(ctx, new Vector3());
  const combat = new Combat(ctx, player, { combatants: [], victims: () => [], kindOf: () => 'guard', onKill: NOTHING });
  const run = (seconds: number, key?: string): void => {
    if (key) pressed.add(key);
    for (let t = 0; t < seconds - 1e-9; t += FRAME) {
      player.update(FRAME);
      combat.update(FRAME, true);
      pressed.clear();
    }
  };
  return { player, combat, run };
}

describe('an attack pressed while he cannot strike', () => {
  it('comes as soon as the move he is in ends', () => {
    const { run } = alone();
    run(MOVES.shove.duration - COMBO.remembers + 0.1, 'KeyG');
    const before = swings;
    run(FRAME, 'KeyE');
    expect(swings).toBe(before);
    run(0.6);
    expect(swings).toBe(before + 1);
  });

  it('comes when he lands', () => {
    const { player, run } = alone();
    player.teleport(0, 1, 0, 0);
    run(IN_THE_AIR);
    expect(player.mode).toBe('air');
    run(FRAME, 'KeyE');
    expect(swings).toBe(0);
    run(0.6);
    expect(swings).toBe(1);
  });

  it('is forgotten on a long fall', () => {
    const { player, run } = alone();
    player.teleport(0, 8, 0, 0);
    run(IN_THE_AIR);
    run(FRAME, 'KeyE');
    run(3);
    expect(swings).toBe(0);
  });

  it('is forgotten when the mission starts again', () => {
    const { player, combat, run } = alone();
    run(FRAME, 'KeyG');
    run(FRAME, 'KeyE');
    const before = swings;
    combat.reset();
    player.teleport(0, 0, 0, 0);
    run(1);
    expect(swings).toBe(before);
  });
});
