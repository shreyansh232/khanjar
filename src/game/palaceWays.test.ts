// The way from the inner gate to the desk, and from there through the west rooms to the dark hall, walked past the real men on
// their real rounds: every stretch lets through a man who picks his moment, and the rooms between are safe.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Guard } from '../ai/guards';
import { CollisionWorld } from '../core/collision';
import type { Character, Gait, GameContext, Player } from '../core/types';
import { addLayoutColliders } from '../world/colliders';
import { INNER_WALL } from '../world/fortLayout';
import { RESTRICTED_RATE } from './fortRules';
import { buildGarrison } from './garrison';
import { WELCOME } from './innerGate';
import { goalOf, STEPS } from './objectives';
import { inDarkHall } from './places';

const DT = 1 / 30;
type Spot = readonly [number, number];
type Pace = { readonly speed: number; readonly gait: Gait };
const CREEP: Pace = { speed: 1.3, gait: 'sneak' };
const WALK: Pace = { speed: 1.5, gait: 'walk' };
const FROM_THE_GATE: readonly Spot[] = [[INNER_WALL.x0 - 1, 0], [-133, 5], [-145.9, 10], [-145.9, 12.3], [-152, 12.7], [-152, 15.4]];
const OUT_TO_THE_WEST: readonly Spot[] = [[-152, 15.4], [-152, 10.4], [-153.6, 9], [-157, 9]];
const WEST_ROOMS: readonly Spot[] = [[-157, 9], [-160, 6.5], [-160, -6.5], [-157, -10], [-157, -13]];
const TO_THE_BACK_DOOR: readonly Spot[] = [[-157, -13], [-156.4, -16], [-152.6, -19.4], [-148.6, -20]];

const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) }) as T;

function palace() {
  const collision = new CollisionWorld();
  addLayoutColliders(collision);
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision,
    characters: { create: () => fake<Character>({ root: new Object3D() }) },
  } as unknown as GameContext;
  const { guards, inner } = buildGarrison(ctx, collision);
  const men = guards.filter((man) => man.position.x < INNER_WALL.x1);
  const player = { position: new Vector3(), gait: 'idle', mode: 'ground', onRoof: false };
  const frame = (watching: boolean, welcome: number) => {
    const sighting = { player: player as unknown as Player, blended: false, watching, rateScale: RESTRICTED_RATE };
    for (const man of men) man.update(DT, { ...sighting, passes: welcome > 0 || inner.includes(man) } as Parameters<Guard['update']>[1]);
  };
  /** Whether a man who sets out `start` s into their rounds gets to the end of `path` without an alarm. */
  return (path: readonly Spot[], { speed, gait }: Pace, start: number, welcome = 0): boolean => {
    for (const man of men) man.reset();
    for (let t = 0; t < start; t += DT) frame(false, 0);
    const at = player.position.set(path[0][0], 0, path[0][1]);
    player.gait = gait;
    for (let leg = 1; leg < path.length; welcome -= DT) {
      const [x, z] = path[leg];
      const away = Math.hypot(x - at.x, z - at.z);
      const step = Math.min(1, (speed * DT) / away);
      at.x += (x - at.x) * step;
      at.z += (z - at.z) * step;
      if (step === 1) leg++;
      at.y = Math.max(0, collision.groundAt(at.x, at.z, 0.7, 0.2));
      frame(true, welcome);
      if (men.some((man) => man.state === 'alert')) return false;
    }
    return true;
  };
}

describe('through the palace unseen', () => {
  const goes = palace();
  const share = (path: readonly Spot[], pace: Pace, welcome = 0): number => {
    const starts = Array.from({ length: 32 }, (_, i) => i * 1.5);
    return starts.filter((start) => goes(path, pace, start, welcome)).length / starts.length;
  };

  it('from the inner gate to the desk, straight there at a walk, once let by', () => {
    expect(share(FROM_THE_GATE, WALK, WELCOME)).toBeGreaterThanOrEqual(0.9);
  });

  it('from the desk to the west rooms, as a rule', () => {
    expect(share(OUT_TO_THE_WEST, CREEP)).toBeGreaterThanOrEqual(0.75);
  });

  it('along the west rooms, always', () => {
    expect(share(WEST_ROOMS, CREEP)).toBe(1);
  });

  it('past the man at the back door of the dark hall, when he has gone to the scrolls', () => {
    expect(share(TO_THE_BACK_DOOR, CREEP)).toBeGreaterThanOrEqual(1 / 3);
  });
});

describe('the mark that leads to the dark hall', () => {
  it('goes by the west rooms to its back door, and over the court to its front', () => {
    const next = (x: number, z: number, y = 0) => goalOf(STEPS.hall, { x, y, z });
    const [desk, bedchamber, scrolls] = [next(-156, 21), next(-158, 5), next(-157, -18)];
    expect([desk?.at.x, desk?.at.z]).toEqual([-155, 9]);
    expect([bedchamber?.at.x, bedchamber?.at.z]).toEqual([-157, -14]);
    expect([scrolls?.at.x, scrolls?.at.z]).toEqual([-150, -20]);
    expect(next(-131, 0)).toEqual(STEPS.hall.goal);
    expect(next(-156, 21, 7.7)).toEqual(STEPS.hall.goal);
    expect(inDarkHall({ x: -140, y: 0, z: -20 }) && next(-140, -20)).toBeNull();
  });
});
