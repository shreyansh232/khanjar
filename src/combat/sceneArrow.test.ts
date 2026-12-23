// An arrow still in the air when a scene starts would hang through it and land the moment it ended.
import { Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { GameContext } from '../core/types';
import { Arena } from './arena';
import type { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { Ranged } from './ranged';

/** The arrow's trail is painted on a canvas, which there is none of here. */
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: () => paint });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());

describe('an arrow in flight when a scene starts', () => {
  it('is taken away and never lands', () => {
    const ctx = { scene: new Scene(), collision: new CollisionWorld() } as unknown as GameContext;
    const player = { position: new Vector3(), mode: 'ground' };
    const arena = new Arena(player as never, {} as Effects, (v): v is Combatant => !!v);
    let shot: { from: Vector3; velocity: Vector3 } | null = { from: new Vector3(0, 1.3, 12), velocity: new Vector3(0, 0.5, -30) };
    const archer = { alive: true, drawing: false, takeShot: () => { const loosed = shot; shot = null; return loosed; } };
    let landed = 0;
    const blows = { arrowHitsPlayer: () => { landed++; return 'hit'; } } as unknown as Blows;
    const setup = { combatants: [archer as unknown as Combatant], victims: () => [], kindOf: () => 'guard' as const, onKill: () => undefined };
    const ranged = new Ranged(ctx, arena, blows, {} as Effects, setup);
    ranged.update(1 / 60);
    expect(ranged.arrowsInFlight).toBe(1);
    events.emit('cutsceneStart', { scene: 'kill' });
    expect(ranged.arrowsInFlight).toBe(0);
    for (let t = 0; t < 1; t += 1 / 60) ranged.update(1 / 60);
    expect(landed).toBe(0);
  });
});
