// How long a guard holds on to a running player, with everything that moves him: he chases by himself, but within 12 m
// he counts as fighting and the combat system walks him. Leave that out and he stands still there.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Arena } from '../combat/arena';
import type { Blows } from '../combat/blows';
import type { Combatant } from '../combat/combatant';
import type { Effects } from '../combat/effects';
import { EnemyControl } from '../combat/enemyControl';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext, Player } from '../core/types';
import { createPlayer } from '../player/player';
import { Guard } from './guards';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

/** Shift and forward held on open ground. */
const running = fake<Input>({
  moveAxes: () => ({ forward: 1, strafe: 0 }), isDown: (code: string) => code === 'ShiftLeft', wasPressed: () => false,
  mouseDelta: () => ({ x: 0, y: 0 }),
});

/** Seconds until a guard, alerted `behind` m behind him, gives up; Infinity when he still hunts after `limit`. */
function escapes(limit: number, corners: number, behind = 3): number {
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision: new CollisionWorld(), input: running,
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext;
  const player = createPlayer(ctx, new Vector3()) as Player & { camera: { yaw: number } };
  const guard = new Guard(ctx, [[0, -behind], [0, -behind - 6]], 0, 'regular');
  guard.provoke({ x: 0, z: 0 });
  const arena = new Arena(player, fake<Effects>({}), (v): v is Combatant => v === guard);
  const fight = new EnemyControl(arena, fake<Blows>({}));
  const last = player.position.clone();
  let [run, side] = [0, 1];
  for (let t = 0; t < limit; t += DT) {
    player.update(DT);
    arena.fighters = guard.engaged ? [guard] : [];
    fight.update(DT);
    guard.update(DT, { player, blended: false, watching: true });
    if (guard.state !== 'alert') return t;
    run += player.position.distanceTo(last);
    last.copy(player.position);
    if (run < corners) continue;
    run = 0;
    player.camera.yaw += (side * Math.PI) / 2;
    side = -side;
  }
  return Infinity;
}

describe('running from a guard', () => {
  it('shakes him off on a long straight, after 13 to 14 s', () => {
    const seconds = escapes(30, Infinity);
    expect(seconds).toBeGreaterThan(13);
    expect(seconds).toBeLessThan(14);
  });

  it('does not shake him off round corners 20 m apart', () => {
    expect(escapes(30, 20)).toBe(Infinity);
  });
});

/** A guard 2 m behind Arman on open ground, already fighting him. */
function fighting() {
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision: new CollisionWorld(), input: running,
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext;
  const player = createPlayer(ctx, new Vector3());
  const guard = new Guard(ctx, [[0, -2], [0, -8]], 0, 'regular');
  guard.provoke({ x: 0, z: 0 });
  guard.update(DT, { player, blended: false, watching: true });
  /** Runs `seconds` of the guard's own time. */
  const run = (seconds: number, sighting: { watching: boolean; scene?: boolean }): void => {
    for (let t = 0; t < seconds; t += DT) guard.update(DT, { player, blended: false, ...sighting });
  };
  return { player, guard, run };
}

describe('a scene during a hunt', () => {
  it('takes no time from it: after 8 s he stands where he was, and is soon back in the fight', () => {
    const { guard, run } = fighting();
    const at = guard.position.clone();
    run(8, { watching: false, scene: true });
    expect(guard.state).toBe('alert');
    expect(guard.position.distanceTo(at)).toBe(0);
    // The moment's grace that follows a scene, then he has his eyes back.
    run(1.5, { watching: false });
    run(DT, { watching: true });
    expect(guard.engaged).toBe(true);
  });

  it('stops the clock of a search too', () => {
    const { guard, run } = fighting();
    guard.searchAround({ x: 0, z: 0 });
    run(14, { watching: false, scene: true }); // longer than any search runs
    expect(guard.state).toBe('search');
  });
});

describe('a guard who leaves the fight', () => {
  it('does not hold his half-swung blow over for the next time', () => {
    const { player, guard } = fighting();
    expect(guard.fighter.beginAttack()).toBe(true);
    // A scene: the guards no longer watch him.
    guard.update(DT, { player, blended: false, watching: false });
    expect(guard.engaged).toBe(false);
    expect(guard.fighter.windupLeft).toBe(Infinity);
  });
});

describe('a guard in a fight', () => {
  it('is posed once a frame, and only after the combat has moved him', () => {
    const { player, guard } = fighting();
    const posed: number[] = [];
    guard['body'].character.update = (dt: number) => { posed.push(dt); };
    guard.pose();
    posed.length = 0;
    guard.update(DT, { player, blended: false, watching: true });
    expect(posed).toHaveLength(0);
    guard.pose();
    guard.pose();
    expect(posed).toEqual([DT]);
  });
});
