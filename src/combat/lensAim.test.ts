// The lens swings round scenery on its own; what the player means is still read from the yaw his keys are read by.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { GameContext, PlayerAction } from '../core/types';
import { Arena, type Victim } from './arena';
import type { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { PlayerControl } from './playerControl';
import { Ranged } from './ranged';

/** The knife's glint is painted on a canvas, which there is none of here. */
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: () => paint });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());

/** A guard 8 m off the way the keys face (+z), and one as far off the way the swung lens looks (+x). */
const AHEAD = 1;
const ASIDE = 2;
const guards = (): Combatant[] => [[AHEAD, 0, 8], [ASIDE, 8, 0]].map(([id, x, z]) => ({
  id, position: new Vector3(x, 0, z), alive: true, fighter: { state: 'idle' },
}) as unknown as Combatant);

/** Arman at the origin, facing +z, with the lens swung 90 degrees off the yaw of his keys. */
function swungLens() {
  let action: PlayerAction | null = null;
  const player = {
    position: new Vector3(), controlYaw: 0, yaw: 0, mode: 'ground', character: { root: new Object3D() },
    perform(next: PlayerAction) { action = next; return true; },
  };
  const camera = new PerspectiveCamera();
  camera.lookAt(1, 0, 0);
  const input = { moveAxes: () => ({ forward: 0, strafe: 0 }) };
  const ctx = { input, camera, collision: new CollisionWorld(), scene: new Scene() } as unknown as GameContext;
  const effects = { flash: () => undefined } as unknown as Effects;
  const arena = new Arena(player as never, effects, (v): v is Combatant => !!v);
  return { ctx, arena, effects, play: (dt: number) => action?.update(dt) };
}

describe('with the lens swung aside', () => {
  it('locks on, and so strikes, the guard the keys face', () => {
    const { ctx, arena } = swungLens();
    arena.fighters = guards();
    const controls = new PlayerControl(ctx, arena, {} as Blows, {} as Ranged, () => [], () => []);
    expect(arena.lockNearest(controls.intent())?.id).toBe(AHEAD);
  });

  it.each([
    ['at the guard the keys face', guards()],
    ['straight along the keys with nobody to aim at', []],
  ])('throws a knife %s', (_, victims: Victim[]) => {
    const { ctx, arena, effects, play } = swungLens();
    const setup = { combatants: [], victims: () => victims, kindOf: () => 'guard' as const, onKill: () => undefined };
    const ranged = new Ranged(ctx, arena, {} as Blows, effects, setup);
    const before = new Set(ctx.scene.children);
    expect(ranged.tryThrow()).toBe(true);
    for (let t = 0; t < 0.3; t += 0.02) {
      play(0.02);
      ranged.update(0.02);
    }
    const knife = ctx.scene.children.find((o) => !before.has(o));
    expect(knife?.position.z).toBeGreaterThan(1);
    expect(Math.abs(knife?.position.x ?? NaN)).toBeLessThan(0.3);
  });
});
