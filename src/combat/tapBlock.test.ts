// The block against a tap shorter than a frame: the key is up again before the game hears of it, so only the press
// says it was ever down. A tap must still raise the blade for as long as a blow can be parried, and no longer.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { Arena } from './arena';
import { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { PlayerControl } from './playerControl';
import type { Ranged } from './ranged';
import { PARRY } from './tuning';

const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

type Outcome = 'parried' | 'blocked' | 'hurt';

/** The player in a fight at `fps`, a guard in front of him, and a finger on F. */
function fight(fps: number) {
  const down = new Set<string>();
  const pressed = new Set<string>();
  const input = fake<Input>({
    moveAxes: () => ({ forward: 0, strafe: 0 }), mouseDelta: () => ({ x: 0, y: 0 }),
    isDown: (code: string) => down.has(code), wasPressed: (code: string) => pressed.has(code),
  });
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision: new CollisionWorld(), input,
    characters: { create: () => fake<Character>({ root: new Object3D(), part: () => new Vector3(), bladeSpan: () => null }) },
  } as unknown as GameContext;
  const player = createPlayer(ctx, new Vector3());
  const arena = new Arena(player, fake<Effects>({}), (_): _ is Combatant => true);
  const blows = new Blows(arena, fake({ kindOf: () => 'guard' }));
  const control = new PlayerControl(ctx, arena, blows, fake<Ranged>({ underFire: false }), () => [], () => []);
  const blocked = vi.fn<(perfect: boolean) => void>();
  const foe = fake<Combatant>({
    position: new Vector3(0, 0, 1.4), facing: Math.PI, alive: true, archetype: 'regular', part: () => new Vector3(0, 1.3, 1.4), bladeSpan: () => null,
    fighter: fake({ stats: { damage: 10, breaksBlock: false }, blocked }),
  });
  const dt = 1 / fps;
  let time = 0;
  const frame = (): void => {
    player.update(dt);
    control.update(dt, true);
    pressed.clear();
    time += dt;
  };
  return {
    arena, frame, dt,
    get time() { return time; },
    press(): void { pressed.add('KeyF'); down.add('KeyF'); },
    release(): void { down.delete('KeyF'); },
    /** Down and up again between two frames. */
    tap(): void { pressed.add('KeyF'); },
    run(seconds: number): void { for (let i = 0; i < Math.round(seconds * fps); i++) frame(); },
    blow(): Outcome {
      const health = arena.vitals.health;
      blocked.mockClear();
      blows.enemyBlow(foe);
      if (arena.vitals.health < health) return 'hurt';
      return blocked.mock.calls[0][0] ? 'parried' : 'blocked';
    },
  };
}

describe.each([60, 30, 20])('the block at %i frames a second', (fps) => {
  it.each([0.05, 0.1, 0.2])('parries a blow %f s after a tap too short for a frame to see held', (due) => {
    const f = fight(fps);
    f.tap();
    f.frame();
    f.run(due);
    expect(f.blow()).toBe('parried');
  });

  it('is down again once a tap’s parry window is past', () => {
    const f = fight(fps);
    f.tap();
    f.frame();
    f.run(PARRY.window + 0.1);
    expect(f.arena.blocking).toBe(false);
    expect(f.blow()).toBe('hurt');
    f.run(1);
    expect(f.arena.blocking).toBe(false);
  });

  it('behaves as it did when the key is held: a parry at first, then a block, then nothing once it is let go', () => {
    const f = fight(fps);
    f.press();
    f.frame();
    f.run(0.1);
    expect(f.blow()).toBe('parried');
    f.run(0.5);
    expect(f.blow()).toBe('blocked');
    f.release();
    f.frame();
    f.frame();
    expect(f.arena.blocking).toBe(false);
  });

  it('parries again on a second tap a little later', () => {
    const f = fight(fps);
    f.tap();
    f.frame();
    f.run(0.45);
    f.tap();
    f.frame();
    f.run(0.1);
    expect(f.blow()).toBe('parried');
  });

  it.each([['too short to be seen held', 0], ['of 60 ms', 0.06]])('is not kept up by mashing F 8 times a second, taps %s', (_, length) => {
    const f = fight(fps);
    let next = 0;
    let up = 0;
    let stretch = 0;
    let longest = 0;
    while (f.time < 4) {
      if (f.time >= next - 1e-9) {
        if (length) f.press();
        else f.tap();
        next += 1 / 8;
      }
      if (f.time >= next - 1 / 8 + length - 1e-9) f.release();
      f.frame();
      stretch = f.arena.blocking ? stretch + f.dt : 0;
      longest = Math.max(longest, stretch);
      if (f.arena.blocking) up += f.dt;
    }
    // The first tap's window may run on into a press that is down as it ends; it is never more than that.
    expect(longest).toBeLessThan(2 * PARRY.window);
    expect(up / f.time).toBeLessThan(0.65);
  });
});
