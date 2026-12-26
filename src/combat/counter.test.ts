// Strike out of a block: a blade raised early lays the man open, one raised at the last moment kills him, and the game
// tells the two apart for eye and ear.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { Arena } from './arena';
import { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { EnemyFighter } from './fighter';
import { PlayerControl } from './playerControl';
import type { Ranged } from './ranged';
import { timeWarp } from './timeWarp';
import { ARCHETYPES, MOVES } from './tuning';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;
const offs: Array<() => void> = [];
afterEach(() => {
  for (const off of offs.splice(0)) off();
  timeWarp.reset();
});

/** A guard swings at Arman, who raises his blade `before` s ahead of the blow and strikes as soon as it has met. */
function counterAfter(before: number, ready = (_: EnemyFighter): void => undefined) {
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
  let flashes = 0;
  const arena = new Arena(player, fake<Effects>({ flash: () => { flashes++; } }), (_): _ is Combatant => true);
  const blows = new Blows(arena, fake({ kindOf: () => 'guard' }));
  const control = new PlayerControl(ctx, arena, blows, fake<Ranged>({ underFire: false }), () => [], () => []);
  const fighter = new EnemyFighter('regular', () => 0.999);
  const foe = fake<Combatant>({
    id: 1, position: new Vector3(0, 0, 1.4), facing: Math.PI, archetype: 'regular', aware: true, fighter,
    part: () => new Vector3(0, 1.3, 1.4), bladeSpan: () => null,
    get alive() { return fighter.alive; }, kill: () => fighter.kill(),
  });
  arena.fighters = [foe];
  let perfect: boolean | undefined;
  offs.push(events.on('parry', (e) => { perfect = e.perfect; }));
  const frame = (): void => {
    player.update(DT);
    control.update(DT, true);
    if (fighter.step(DT) === 'impact') blows.enemyBlow(foe);
    pressed.clear();
    timeWarp.tick(DT);
  };
  fighter.beginAttack();
  ready(fighter);
  while (perfect === undefined) {
    if (fighter.windupLeft <= before) down.add('KeyF');
    frame();
  }
  pressed.add('KeyE');
  for (let t = 0; t < MOVES.counter.hitAt + 0.25; t += DT) frame();
  return { fighter, perfect, flashes, health: arena.vitals.health };
}

describe('a counter', () => {
  it('out of an early block wounds him, and he is left reeling', () => {
    const { fighter, perfect, flashes, health } = counterAfter(0.4);
    expect({ perfect, flashes, health }).toEqual({ perfect: false, flashes: 0, health: 100 });
    expect(fighter.state).toBe('stagger');
    expect(fighter.health).toBe(ARCHETYPES.regular.health - MOVES.counter.wound);
  });

  it('out of a perfect parry kills him, and the parry flashes', () => {
    const { fighter, perfect, flashes } = counterAfter(0.12);
    expect({ perfect, flashes }).toEqual({ perfect: true, flashes: 1 });
    expect(fighter.alive).toBe(false);
  });

  it('kills after any block while the first lesson stands', () => {
    expect(counterAfter(0.4, (fighter) => fighter.easeForLesson()).fighter.alive).toBe(false);
  });
});
