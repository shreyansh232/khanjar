// A man on a stall's awning stands on its cloth, not in it: what is solid is held against what is drawn.
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { Batcher } from './batch';
import { STALLS } from './layout';
import { addStalls } from './stalls';

const collision = new CollisionWorld();
const batch = new Batcher();
addStalls(batch, collision);
const material = new MeshBasicMaterial({ side: DoubleSide });
const cloth = batch.rest().merged.filter(({ key }) => key === 'cloth').map(({ shape }) => new Mesh(shape, material));
const DOWN = new Vector3(0, -1, 0);

/** The height of the highest cloth over (x, z), m. */
const drawn = (x: number, z: number): number =>
  new Raycaster(new Vector3(x, 5, z), DOWN).intersectObjects(cloth)[0]?.point.y ?? 0;

describe('a stall’s awning', () => {
  it('is solid to within 3 cm of its cloth, from the lip by the street to the back', () => {
    for (const [x, z] of STALLS) {
      let furthest = 0;
      for (let out = 2.31; out < 3.95; out += 0.04) {
        for (const along of [-1.3, -0.6, 0.03, 0.6, 1.3]) {
          const at = Math.sign(x) * out;
          furthest = Math.max(furthest, Math.abs(collision.groundAt(at, z + along, 2.45) - drawn(at, z + along)));
        }
      }
      expect(furthest).toBeLessThanOrEqual(0.03);
    }
  });

  it('keeps its lip by the street 2.2 m high, with room for the crowd under it', () => {
    for (const [x, z] of STALLS) {
      const lip = Math.sign(x) * 2.31;
      expect(collision.groundAt(lip, z, 2.2)).toBeCloseTo(2.2, 6);
      expect(collision.solidAt(lip, 2.05, z)).toBe(false);
      expect(collision.solidAt(lip, 2.1, z)).toBe(true);
    }
  });
});

/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) }) as T;

describe('running at a stall', () => {
  it('takes him up by its lip and across to the back without a check', () => {
    const [x, z] = STALLS[0];
    const street = new CollisionWorld();
    street.add(new Box3(new Vector3(-9, -1, z - 9), new Vector3(9, 0, z + 9)), false, 'ground');
    addStalls(new Batcher(), street);
    const input = fake<Input>({
      moveAxes: () => ({ forward: 1, strafe: 0 }), isDown: (code: string) => code === 'ShiftLeft',
      wasPressed: () => false, mouseDelta: () => ({ x: 0, y: 0 }),
    });
    const player = createPlayer({
      camera: new PerspectiveCamera(), scene: new Scene(), collision: street, input,
      characters: { create: () => fake<Character>({ root: new Object3D() }) },
    } as unknown as GameContext, new Vector3());
    player.teleport(0, 0, z, Math.atan2(Math.sign(x), 0));
    let highest = 0;
    let slowest = Infinity;
    for (let frame = 0; frame < 180 && Math.abs(player.position.x) < 4.2; frame++) {
      const before = Math.abs(player.position.x);
      player.update(1 / 60);
      highest = Math.max(highest, player.position.y);
      // Past the pull onto it, every frame carries him on.
      if (before > 2.9) slowest = Math.min(slowest, Math.abs(player.position.x) - before);
    }
    expect(Math.abs(player.position.x)).toBeGreaterThanOrEqual(4.2);
    expect(highest).toBeGreaterThan(2.4);
    expect(slowest).toBeGreaterThan(0.02);
  });
});
