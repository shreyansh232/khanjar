import { Box3, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { createPlayer } from './player';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

/** Where he stands two seconds after a tap on Space, `before` m from a stall that he faces; `walking`: forward is held. */
function afterTap(before: number, walking: boolean, tapAt: number): Vector3 {
  let frame = 0;
  // The key is up again before the frame that hears of it.
  const input = fake<Input>({
    moveAxes: () => ({ forward: walking ? 1 : 0, strafe: 0 }), isDown: () => false,
    wasPressed: (code: string) => code === 'Space' && frame === tapAt, mouseDelta: () => ({ x: 0, y: 0 }),
  });
  const collision = new CollisionWorld();
  collision.add(new Box3(new Vector3(-1.2, 0, 0), new Vector3(1.2, 2.3, 1.05)), false, 'stall');
  collision.add(new Box3(new Vector3(-1.35, 2.06, -0.6), new Vector3(1.35, 2.2, 1.05)), false, 'stall');
  const player = createPlayer({
    camera: new PerspectiveCamera(), scene: new Scene(), collision, input,
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext, new Vector3());
  player.teleport(0, 0, -before, 0);
  for (; frame < tapAt + 120; frame++) player.update(DT);
  return player.position;
}

describe('a tap on Space shorter than a frame, at a stall', () => {
  it.each([0.4, 0.6, 0.9, 1.2])('takes him up from %s m before it, walking at it or facing it', (before) => {
    for (const tapAt of [0, 7, 30]) expect(afterTap(before, true, tapAt).y).toBeGreaterThan(2.1);
    expect(afterTap(before, false, 0).y).toBeGreaterThan(2.1);
  });

  it('is a jump on the spot where there is nothing to get onto', () => {
    expect(afterTap(4, false, 0)).toMatchObject({ x: 0, y: 0, z: -4 });
  });
});

/** A figure with the limbs a ledge climb asks for. */
function rig(): Object3D {
  const root = new Object3D();
  for (const name of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) root.add(Object.assign(new Object3D(), { name }));
  return root;
}

describe('a tap shorter than a frame at a roof’s edge, Shift held and running', () => {
  /**
   * Runs him at the edge of the roof he stands on; on frame `tapAt` `key` goes down and, `seen`, is still down when
   * the frame looks. Returns how he moves just after.
   */
  function runAt(at: [x: number, y: number, z: number, yaw: number], key: string, tapAt: number, seen: boolean) {
    let frame = 0;
    const collision = new CollisionWorld();
    addLayoutColliders(collision);
    const input = fake<Input>({
      moveAxes: () => ({ forward: 1, strafe: 0 }),
      isDown: (code: string) => code === 'ShiftLeft' || code === 'KeyW' || (seen && code === key && frame === tapAt),
      wasPressed: (code: string) => code === key && frame === tapAt,
      mouseDelta: () => ({ x: 0, y: 0 }),
    });
    const player = createPlayer({
      camera: new PerspectiveCamera(), scene: new Scene(), collision, input,
      characters: { create: () => fake<Character>({ root: rig() }) },
    } as unknown as GameContext, new Vector3());
    player.teleport(...at);
    for (; frame <= tapAt; frame++) player.update(DT);
    const before = player.position.clone();
    for (let i = 0; i < 6; i++, frame++) player.update(DT);
    return { mode: player.mode, speed: Math.hypot(player.position.x - before.x, player.position.z - before.z) / (6 * DT) };
  }

  const frames = Array.from({ length: 40 }, (_, i) => i);

  /** Half a metre short of the roof’s west edge, facing over it. */
  const beforeEdge = (): [number, number, number, number] => {
    const collision = new CollisionWorld();
    addLayoutColliders(collision);
    let x = -9;
    while (collision.groundAt(x, -20, 7) > 6.9) x -= 0.02;
    return [x + 0.5, 7, -20, -Math.PI / 2];
  };

  it('takes the long leap on Space, on every frame a key seen held would', () => {
    const roof = beforeEdge();
    const leaps = frames.filter((k) => runAt(roof, 'Space', k, true).speed > 6);
    expect(leaps.length).toBeGreaterThan(0);
    for (const k of leaps) expect(runAt(roof, 'Space', k, false).speed, `tap on frame ${k}`).toBeGreaterThan(6);
  });

  it('lowers himself over it on C, on every frame a key seen held would', () => {
    const roof: [number, number, number, number] = [-5.2, 7, -20, Math.PI / 2];
    const lowers = frames.filter((k) => runAt(roof, 'KeyC', k, true).mode === 'climb');
    expect(lowers.length).toBeGreaterThan(0);
    for (const k of lowers) expect(runAt(roof, 'KeyC', k, false).mode, `tap on frame ${k}`).toBe('climb');
  });
});
