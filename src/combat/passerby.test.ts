// A passer-by at arm's length is named, so that a press is never a surprise, but he is no foe to be taught on.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, Player } from '../core/types';
import type { Victim } from './arena';
import { Combat } from './director';

/** Effects and blades are painted on canvases, which there are none of here. */
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: () => paint });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());

/** Arman standing still with `man` a metre in front of him, one frame on. */
function beside(man: Omit<Victim, 'position' | 'alive' | 'kill'>) {
  const player = {
    position: new Vector3(), controlYaw: 0, yaw: 0, mode: 'ground', gait: 'idle', onRoof: false, alive: true, stance: null,
    character: { root: new Object3D() },
  } as unknown as Player;
  const input = { moveAxes: () => ({ forward: 0, strafe: 0 }), wasPressed: () => false, isDown: () => false };
  const ctx = { input, scene: new Scene(), camera: new PerspectiveCamera(), collision: new CollisionWorld() } as unknown as GameContext;
  const victim: Victim = { position: new Vector3(0, 0, 1), alive: true, kill: () => undefined, ...man };
  const combat = new Combat(ctx, player, { combatants: [], victims: () => [victim], kindOf: () => 'civilian', onKill: () => undefined });
  combat.update(1 / 60, true);
  return combat;
}

describe('the strike prompt', () => {
  it('names a passer-by without calling him a foe', () => {
    const combat = beside({ bystander: true });
    expect([combat.strikeReady(), combat.foeAtHand()]).toEqual([true, false]);
  });

  it('calls an armed man or the mark a foe', () => {
    const combat = beside({});
    expect([combat.strikeReady(), combat.foeAtHand()]).toEqual([true, true]);
  });
});
