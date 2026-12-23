// A roll pressed just after an archer looses must get Arman clear: the real controls, arrows and body, stepped as
// the game steps them (player, then the press, then combat) at short and long frames.
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { GameContext, PlayerAction } from '../core/types';
import { PlayerBody } from '../player/body';
import { inputDirection, MOVE } from '../player/locomotion';
import { Arena } from './arena';
import { leadAim } from './ballistics';
import { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { PlayerControl } from './playerControl';
import { Ranged } from './ranged';
import { RANGED } from './tuning';

/** The arrow's own textures are painted on a canvas, which there is none of here. */
beforeAll(() => {
  const paint: unknown = new Proxy(() => paint, { get: () => paint });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});
afterAll(() => vi.unstubAllGlobals());

const START = new Vector3(0, 0, -36);
const ARCHER = { x: 0, y: 1.5, z: -8 };
/** When the player answers the loose, s. */
const REACTS = 0.12;

function keys() {
  const down = new Set<string>();
  const pressed = new Set<string>();
  return {
    press(code: string) { pressed.add(code); down.add(code); },
    endFrame: () => pressed.clear(),
    isDown: (code: string) => down.has(code),
    wasPressed: (code: string) => pressed.has(code),
    consume: (code: string) => pressed.delete(code),
    moveAxes: () => ({ forward: 0, strafe: Number(down.has('KeyD')) - Number(down.has('KeyA')) }),
  };
}

/** Arman as the player controller moves him: walking by the keys, or carried by whatever move combat hands him. */
function arman(collision: CollisionWorld, input: ReturnType<typeof keys>) {
  const body = new PlayerBody(START.clone(), collision);
  let action: PlayerAction | null = null;
  return {
    position: body.position,
    yaw: 0,
    controlYaw: 0,
    gait: 'idle' as const,
    onRoof: false,
    reserveSpace: false,
    character: { flinch: () => undefined },
    get mode() { return body.mode; },
    perform(next: PlayerAction): boolean {
      action = next;
      body.mode = 'action';
      return true;
    },
    step(dt: number): void {
      const move = action?.update(dt);
      const axes = input.moveAxes();
      const walk = inputDirection(0, axes.forward, axes.strafe);
      const drive = move ? move.drive ?? { x: 0, z: 0 } : { x: walk.x * MOVE.walkSpeed, z: walk.z * MOVE.walkSpeed };
      body.step(dt, drive, move?.drive ? 60 : MOVE.accel);
      if (!move?.done) return;
      action = null;
      body.mode = 'ground';
    },
  };
}

/** One arrow from 28 m, A + V pressed `REACTS` after it leaves. `lensYaw` is where the drawn camera looks. */
function duel(dt: number, lensYaw = 0) {
  const collision = new CollisionWorld();
  const input = keys();
  const camera = new PerspectiveCamera();
  camera.lookAt(Math.sin(lensYaw), 0, Math.cos(lensYaw));
  const player = arman(collision, input);
  const ctx = { input, camera, collision, scene: new Scene() } as unknown as GameContext;
  const effects = { flash: () => undefined, burst: () => undefined, kick: () => undefined } as unknown as Effects;
  const arena = new Arena(player as never, effects, (v): v is Combatant => !v);
  const chest = { x: START.x, y: 1.2, z: START.z };
  const { velocity } = leadAim(ARCHER, chest, { x: 0, y: 0, z: 0 }, RANGED.arrow.speed, RANGED.arrow.gravity);
  let shot: { from: Vector3; velocity: Vector3 } | null = { from: new Vector3().copy(ARCHER), velocity: new Vector3().copy(velocity) };
  const archer = { alive: true, drawing: false, takeShot: () => { const s = shot; shot = null; return s; } };
  const setup = { combatants: [archer as unknown as Combatant], victims: () => [], kindOf: () => 'guard' as const, onKill: () => undefined };
  const blows = new Blows(arena, setup);
  const ranged = new Ranged(ctx, arena, blows, effects, setup);
  const controls = new PlayerControl(ctx, arena, blows, ranged, () => [], () => []);
  let dodges = 0;
  let loosed = Infinity;
  let now = 0;
  const off = [events.on('dodge', () => { dodges++; }), events.on('arrowLoose', () => { loosed = now; })];
  for (let pressed = false; now < 1.5; input.endFrame()) {
    now += dt;
    player.step(dt);
    if (!pressed && now - loosed >= REACTS - 1e-9) {
      input.press('KeyA');
      input.press('KeyV');
      pressed = true;
    }
    controls.update(dt, false);
    ranged.update(dt);
  }
  off.forEach((stop) => stop());
  return { dodges, health: arena.vitals.health, x: player.position.x, z: player.position.z - START.z };
}

describe('a roll under fire', () => {
  it.each([1 / 60, 1 / 20, 0.1, 0.25])('gets clear of the arrow with %f s frames', (dt) => {
    const { dodges, health, x } = duel(dt);
    expect({ dodges, health }).toEqual({ dodges: 1, health: 100 });
    expect(x).toBeGreaterThan(1.5);
  });

  it('goes the way the keys walk, even while the lens has swung round to see past a pier', () => {
    const { health, x, z } = duel(1 / 60, 1.45);
    expect(health).toBe(100);
    expect(Math.abs(z)).toBeLessThan(0.5);
    expect(x).toBeGreaterThan(1.5);
  });
});
