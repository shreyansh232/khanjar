import { Box3, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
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
