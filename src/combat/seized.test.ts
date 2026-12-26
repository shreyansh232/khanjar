// A man seized for a killing blow that never comes: the player is struck, or dies, before his blade arrives. The man
// must be let go, or he stands frozen for the rest of the fight.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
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
import { MOVES } from './tuning';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

afterEach(() => timeWarp.reset());

/** The player in a fight, one guard at arm's length in front of him. */
function fight() {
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
  const fighter = new EnemyFighter('regular', () => 0.999);
  const foe = fake<Combatant>({
    id: 1, position: new Vector3(0, 0, 1.4), facing: Math.PI, archetype: 'regular', aware: true, fighter,
    part: () => new Vector3(0, 1.3, 1.4), bladeSpan: () => null,
    get alive() { return fighter.alive; }, kill: () => fighter.kill(),
  });
  arena.fighters = [foe];
  const frame = (): void => {
    player.update(DT);
    control.update(DT, true);
    pressed.clear();
    timeWarp.tick(DT);
  };
  return {
    fighter, player, frame,
    press: (code: string): void => { pressed.add(code); down.add(code); },
    run: (seconds: number): void => { for (let t = 0; t < seconds; t += DT) frame(); },
    /** An arrow out of nowhere, before the kill can land. */
    struck: (damage: number): void => { blows.arrowHitsPlayer(new Vector3(0, 0, -1), damage); },
    /** The kill the player is offered, begun with the press that starts it. */
    begin: {
      finisher(): void {
        fighter.health = 5;
        this.pressE();
      },
      'chain kill'(): void {
        arena.streak.onKill('counter');
        this.pressE();
      },
      counter(): void {
        fighter.health = MOVES.counter.wound;
        fighter.beginAttack();
        while (fighter.windupLeft > MOVES.counter.lead) fighter.step(DT);
        down.add('KeyF');
        pressed.add('KeyF');
        frame();
        this.pressE();
      },
      pressE(): void {
        pressed.add('KeyE');
        frame();
      },
    },
  };
}

describe.each(['finisher', 'chain kill', 'counter'] as const)('a %s', (kill) => {
  it('seizes the man, and kills him when nothing comes between', () => {
    const f = fight();
    f.begin[kill]();
    expect(f.fighter.state).toBe('seized');
    f.run(1.5);
    expect(f.fighter.alive).toBe(false);
  });

  it.each([['struck', 5], ['killed', 1000]])('lets him go when the player is %s before it lands', (_, damage) => {
    const f = fight();
    f.begin[kill]();
    f.frame();
    f.struck(damage);
    f.run(1.5);
    expect(f.fighter.alive).toBe(true);
    expect(f.fighter.state).toBe('ready');
  });
});
