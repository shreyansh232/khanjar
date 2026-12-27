// The magazine is there to be got through by a man who looks first and then creeps. The real men walk their real
// rounds here, and somebody is sent in at every half second of one: the creeper gets his chance, the stroller does not.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Guard } from '../ai/guards';
import { CARRY, hearers, WHISTLE_LOOKERS } from '../ai/hearing';
import { Posse } from '../ai/standoff';
import { CollisionWorld } from '../core/collision';
import type { Character, Gait, GameContext, Player } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { HAY_TO_HIDE_IN } from '../world/fortYard';
import { RESTRICTED_RATE } from './fortRules';
import { magazineMen, ROUND_SECONDS, SITTING } from './magazine';
import { MAGAZINE_DOOR } from './places';

const DT = 1 / 30;
type Spot = readonly [number, number];
const DOOR: Spot = [MAGAZINE_DOOR.x, 13.3];
/** Where he gets into the straw from, just inside the door. */
const MOUTH: Spot = [-118.5, 14.1];
/** Up the east side to the sacks, between the table and the guns. */
const BY_THE_EAST: readonly Spot[] = [MOUTH, [-117.2, 14.6], [-115.2, 16], [-115.2, 21], [-113.8, 21.6], [-113.6, 23.6], [-113.1, 24.2]];
const CREEP = { speed: 1.3, gait: 'sneak' } as const;
const STROLL = { speed: 1.5, gait: 'walk' } as const;
/** At the sacks he needs this long for the key, s. */
const FOR_THE_KEY = 2;

const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) }) as T;

function magazine() {
  const collision = new CollisionWorld();
  addLayoutColliders(collision);
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision,
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext;
  const men = magazineMen(ctx, new Posse());
  const player = { position: new Vector3(), gait: 'idle', mode: 'ground', onRoof: false };
  const frame = (watching: boolean, seeing: readonly Guard[] = men) => {
    for (const man of men) {
      man.update(DT, { player: player as unknown as Player, blended: false, watching: watching && seeing.includes(man), rateScale: RESTRICTED_RATE });
    }
  };
  /** Sets them on their rounds, and lets `seconds` of one go by with nobody about. */
  const begin = (seconds: number) => {
    for (const man of men) man.reset();
    men[0].stand(SITTING);
    for (let t = 0; t < seconds; t += DT) frame(false);
  };
  /** A man goes by `path`; says whether anybody stared at him, and whether anybody raised the alarm. */
  const go = (path: readonly Spot[], { speed, gait }: { speed: number; gait: Gait }, linger: number) => {
    player.position.set(path[0][0], 0, path[0][1]);
    player.gait = gait;
    let leg = 1;
    let still = 0;
    let stared = false;
    while (still < linger || leg < path.length) {
      if (leg < path.length) {
        const [x, z] = path[leg];
        const away = Math.hypot(x - player.position.x, z - player.position.z);
        if (away <= speed * DT) {
          player.position.set(x, 0, z);
          leg++;
        } else {
          player.position.x += ((x - player.position.x) / away) * speed * DT;
          player.position.z += ((z - player.position.z) / away) * speed * DT;
        }
      } else still += DT;
      frame(true);
      stared ||= men.some((man) => man.state !== 'patrol');
      if (men.some((man) => man.state === 'alert')) return { stared: true, alarm: true };
    }
    return { stared, alarm: false };
  };
  return { men, player, collision, frame, begin, go };
}

/** Every half second of a round. */
const STARTS = Array.from({ length: Math.floor(ROUND_SECONDS / 0.5) }, (_, i) => i * 0.5);
const share = <T>(all: readonly T[], holds: (one: T) => boolean): number => all.filter(holds).length / all.length;

describe('the men of the magazine', () => {
  const room = magazine();
  const sent = (path: readonly Spot[], pace: typeof CREEP | typeof STROLL, linger: number) => STARTS.map((start) => {
    room.begin(start);
    return room.go(path, pace, linger);
  });

  it('let a creeping man from the door into the straw, as a rule', () => {
    const runs = sent([DOOR, MOUTH], CREEP, 0);
    expect(share(runs, (run) => run.alarm)).toBeLessThanOrEqual(0.25);
  });

  it('can be crept past, from the straw to the sacks, by one who picks his moment: a gap every round', () => {
    const runs = sent(BY_THE_EAST, CREEP, FOR_THE_KEY);
    expect(share(runs, (run) => !run.stared)).toBeGreaterThanOrEqual(0.25);
  });

  it('find out most who walk upright straight to the sacks', () => {
    const runs = sent([DOOR, [-113.1, 24.2]], STROLL, FOR_THE_KEY);
    expect(share(runs, (run) => run.alarm)).toBeGreaterThanOrEqual(0.75);
  });

  it('send one who hears a whistle to the straw, and the rest rarely see him taken there', () => {
    const [x, z] = HAY_TO_HIDE_IN.find(([hx, hz]) => Math.hypot(hx - MOUTH[0], hz - MOUTH[1]) < 2)!;
    const from = new Vector3(MOUTH[0], 0, MOUTH[1]);
    const runs = STARTS.map((start) => {
      room.begin(start);
      room.player.position.copy(from);
      const ears = room.men.filter((man) => man.listening);
      for (const man of hearers(ears, from, CARRY.whistle, (ear) => ear.canSee(from, 0.4), WHISTLE_LOOKERS)) man.hear(from);
      let taken: Guard | undefined;
      for (let t = 0; t < 25 && !taken; t += DT) {
        room.frame(false);
        taken = room.men.find((man) => Math.hypot(man.position.x - from.x, man.position.z - from.z) <= 1.5);
      }
      if (!taken) return { came: false, seen: false };
      // Out of the straw beside him, and the blade is already on its way.
      room.player.position.set((taken.position.x + x) / 2, 0, (taken.position.z + z) / 2);
      room.player.gait = 'walk';
      taken.kill();
      let seen = false;
      for (let t = 0; t < 1.5; t += DT) {
        room.frame(true);
        seen ||= room.men.some((man) => man.alive && man.state !== 'patrol');
      }
      return { came: true, seen };
    });
    expect(share(runs, (run) => run.came)).toBe(1);
    expect(share(runs, (run) => run.seen)).toBeLessThanOrEqual(0.2);
  });
});
