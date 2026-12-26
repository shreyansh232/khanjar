import { Box3, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from './player';
import { SNEAK } from './sneak';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

/** A man on open ground with the keys in `held`; `tap` presses one for a single frame. Time passes by `run`. */
function man() {
  const held = new Set<string>();
  let tapped = '';
  const input = fake<Input>({
    moveAxes: () => ({ forward: held.has('KeyW') ? 1 : 0, strafe: 0 }), isDown: (code: string) => held.has(code),
    wasPressed: (code: string) => code === tapped, mouseDelta: () => ({ x: 0, y: 0 }),
  });
  const collision = new CollisionWorld();
  collision.add(new Box3(new Vector3(-60, -1, -60), new Vector3(60, 0, 60)), false, 'ground');
  const player = createPlayer({
    camera: new PerspectiveCamera(), scene: new Scene(), collision, input,
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext, new Vector3());
  const run = (seconds: number): void => {
    for (let i = 0; i < seconds / DT; i++) {
      player.update(DT);
      tapped = '';
    }
  };
  const tap = (code: string): void => {
    tapped = code;
    run(DT);
  };
  const pace = (): number => {
    const before = player.position.clone();
    run(0.5);
    return player.position.distanceTo(before) / 0.5;
  };
  return { player, held, tap, run, pace };
}

describe('creeping', () => {
  it('goes down on C, stays down standing and walking, and rises on C again', () => {
    const { player, held, tap, run, pace } = man();
    tap('KeyC');
    run(0.2);
    expect(player.gait).toBe('sneak');
    held.add('KeyW');
    run(1);
    expect(player.gait).toBe('sneak');
    expect(pace()).toBeGreaterThan(SNEAK.speed - 0.15);
    expect(pace()).toBeLessThan(SNEAK.speed + 0.05);
    tap('KeyC');
    run(1);
    expect(player.gait).toBe('walk');
  });

  it.each(['ShiftLeft', 'Space'])('is over once he runs or jumps (%s)', (key) => {
    const { player, held, tap, run } = man();
    tap('KeyC');
    held.add('KeyW');
    run(0.5);
    if (key === 'Space') tap(key);
    else held.add(key);
    run(1.5);
    held.delete(key);
    run(0.5);
    expect(player.gait).toBe('walk');
  });

  it('is not begun by C with Shift held, which is free-running down', () => {
    const { player, held, tap, run } = man();
    held.add('ShiftLeft').add('KeyW');
    run(0.5);
    tap('KeyC');
    run(0.5);
    expect(player.gait).toBe('run');
  });

  it('is over once any other move takes him', () => {
    const { player, tap, run } = man();
    tap('KeyC');
    run(0.2);
    player.perform({ update: () => ({ position: null, anim: 'stab', done: true }) });
    run(0.5);
    expect(player.gait).toBe('idle');
  });
});
