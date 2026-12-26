// A guard's wind-up is told to his body every frame, so that he gathers for the blow; when the swing starts and when it
// lands stay as they were.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Input } from '../core/input';
import type { AnimName, Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { Arena } from './arena';
import { Blows } from './blows';
import type { Combatant } from './combatant';
import type { Effects } from './effects';
import { EnemyControl } from './enemyControl';
import { EnemyFighter } from './fighter';
import { ARCHETYPES, READ } from './tuning';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

interface Told { left: number; of: number; into: AnimName }

/** A guard at arm's length winds up: what his body is told, and how long before the blow his swing starts. */
function windUp(start: (fighter: EnemyFighter) => void): { told: Told[]; swungWith: number } {
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision: new CollisionWorld(),
    input: fake<Input>({ moveAxes: () => ({ forward: 0, strafe: 0 }), mouseDelta: () => ({ x: 0, y: 0 }) }),
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext;
  const arena = new Arena(createPlayer(ctx, new Vector3()), fake<Effects>({}), (_): _ is Combatant => true);
  const control = new EnemyControl(arena, new Blows(arena, fake({ kindOf: () => 'guard' })));
  const fighter = new EnemyFighter('regular', () => 0);
  const told: Told[] = [];
  arena.fighters = [fake<Combatant>({
    id: 1, position: new Vector3(0, 0, 1.4), facing: Math.PI, archetype: 'regular', aware: true, fighter,
    swordHand: () => new Vector3(), get alive() { return true; },
    gather: (left: number, of: number, into: AnimName) => { told.push({ left, of, into }); },
  })];
  let swungWith = 0;
  const off = events.on('swing', () => { swungWith = fighter.windupLeft; });
  start(fighter);
  while (fighter.state === 'windup') control.update(DT);
  off();
  return { told, swungWith };
}

describe('a guard’s wind-up', () => {
  it.each([
    ['his own blow', (fighter: EnemyFighter) => fighter.beginAttack(), ARCHETYPES.regular.windup, 'heavy', ARCHETYPES.regular.swingImpact],
    ['an answer', (fighter: EnemyFighter) => { fighter.receive({ weapon: 'sword', damage: 1 }); fighter.answer(); }, READ.answer, 'slash2', READ.swing],
  ] as const)('tells his body of %s every frame, and swings when it did', (_, start, of, into, swingAt) => {
    const { told, swungWith } = windUp(start);
    expect(told.length).toBeCloseTo(of / DT, -0.5);
    for (const each of told) expect(each).toMatchObject({ of, into });
    told.slice(1).forEach((each, i) => expect(each.left).toBeLessThan(told[i].left));
    expect(swungWith).toBeLessThanOrEqual(swingAt);
    expect(swungWith).toBeGreaterThan(swingAt - DT * 1.5);
  });
});
