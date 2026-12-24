// The court's kerbs, plinth and fountain steps: what he sees underfoot is what he stands on, and none of the low
// ones stops or trips him.
import { Group, MeshBasicMaterial, type Material, type Mesh, Object3D, PerspectiveCamera, Ray, Scene, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { Batcher } from './batch';
import { addLayoutColliders } from './colliders';
import { addFort } from './fort';
import type { MaterialKey } from './materials';

/** The garden and the palace court, [x0, z0, x1, z1]. */
const AREAS = [[-104, -13.5, -89, 13.5], [-156, -11, -131, 11]] as const;
/** How far off an edge may be before he can tell, m. */
const EDGE = 0.15;
const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

const world = new CollisionWorld();
addLayoutColliders(world);

function drawnFort(): Group {
  const made = new Map<string, Material>();
  const materials = new Proxy({} as Record<MaterialKey, Material>, {
    get: (_, key: string) => made.get(key) ?? made.set(key, Object.assign(new MeshBasicMaterial(), { name: key })).get(key),
  });
  const batch = new Batcher();
  batch.plant = () => undefined;
  addFort(batch);
  const fort = new Group();
  batch.build(fort, materials, false);
  fort.updateMatrixWorld(true);
  return fort;
}

/** The triangles of the drawn marble over a court that a man's feet could meet. */
function lowMarble(): Triangle[] {
  const found: Triangle[] = [];
  for (const mesh of drawnFort().children as Mesh[]) {
    if ((mesh.material as Material).name !== 'marble') continue;
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const points = geometry.getAttribute('position');
    for (let i = 0; i < points.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(points, i + k).applyMatrix4(mesh.matrixWorld));
      const near = AREAS.some(([x0, z0, x1, z1]) => [a, b, c].some((p) => p.x > x0 - 8 && p.x < x1 + 8 && p.z > z0 - 8 && p.z < z1 + 8));
      if (near && Math.min(a.y, b.y, c.y) > 0.1 && Math.max(a.y, b.y, c.y) < 1) found.push(new Triangle(a, b, c));
    }
  }
  return found;
}

describe('the court underfoot', () => {
  it('carries him on every low piece of marble, and nowhere on air', () => {
    const marble = lowMarble();
    const ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
    const hit = new Vector3();
    /** Top of the drawn marble under a point, looking down from below the fountain's bowls. */
    const drawn = (x: number, z: number): number => {
      ray.origin.set(x, 1, z);
      return marble.reduce((top, t) => (ray.intersectTriangle(t.a, t.b, t.c, false, hit) ? Math.max(top, hit.y) : top), 0);
    };
    const around = [[0, 0], [EDGE, 0], [-EDGE, 0], [0, EDGE], [0, -EDGE]] as const;
    const sunk: string[] = [];
    const onAir: string[] = [];
    let marbled = 0;
    for (const [x0, z0, x1, z1] of AREAS) {
      for (let x = x0 + 0.13; x < x1; x += 0.29) {
        for (let z = z0 + 0.07; z < z1; z += 0.29) {
          const top = drawn(x, z);
          const stood = world.groundAt(x, z, 0);
          if (top > 0.1 && top <= 0.45) {
            marbled++;
            if (world.groundAt(x, z, 0, EDGE) < top - 0.02) sunk.push(`${x.toFixed(2)},${z.toFixed(2)} drawn ${top.toFixed(2)}`);
          }
          // The kerbs and the plinth only: hay, benches and the like are not marble.
          const marbleHere = world.near(x, z, 0).some((c) => c.tag === 'fort-kerb' || c.tag === 'fort-plinth' || c.tag === 'fort-fountain');
          if (marbleHere && stood > 0.1 && around.every(([dx, dz]) => drawn(x + dx, z + dz) < stood - 0.05)) {
            onAir.push(`${x.toFixed(2)},${z.toFixed(2)} stood ${stood.toFixed(2)}`);
          }
        }
      }
    }
    expect(marbled).toBeGreaterThan(300);
    expect(sunk).toEqual([]);
    expect(onAir).toEqual([]);
  }, 60_000);

  /** Runs him from `from` for `seconds` the way `yaw` faces; what he played and his slowest speed once away. */
  function run(from: [x: number, z: number], yaw: number, seconds: number, keys: readonly string[]) {
    const input = fake<Input>({
      moveAxes: () => ({ forward: 1, strafe: 0 }), isDown: (code: string) => keys.includes(code),
      wasPressed: () => false, mouseDelta: () => ({ x: 0, y: 0 }),
    });
    const played: string[] = [];
    const player = createPlayer({
      camera: new PerspectiveCamera(), scene: new Scene(), collision: world, input,
      characters: { create: () => fake<Character>({ root: new Object3D(), play: (anim: string) => played.push(anim) }) },
    } as unknown as GameContext, new Vector3());
    player.teleport(from[0], 0, from[1], yaw);
    const last = new Vector3().copy(player.position);
    let slowest = Infinity;
    for (let t = 0; t < seconds; t += DT) {
      player.update(DT);
      if (t > 0.8) slowest = Math.min(slowest, Math.hypot(player.position.x - last.x, player.position.z - last.z) / DT);
      last.copy(player.position);
    }
    return { played, slowest, at: player.position };
  }

  const WAYS: readonly [name: string, from: [number, number], yaw: number][] = [
    ['over a parterre bed and the channel', [-151, 10.2], Math.PI],
    ['over both garden channels', [-92, -6], 0],
    ['over the garden plinth', [-101, 0.3], Math.PI / 2],
    ['along the palace channel’s kerb', [-156, 0.65], Math.PI / 2],
  ];
  it.each(WAYS)('lets him run %s without a check', (_, from, yaw) => {
    for (const keys of [['KeyW'], ['KeyW', 'ShiftLeft']]) {
      const { played, slowest } = run(from, yaw, 1.8, keys);
      expect(slowest).toBeGreaterThan(keys.includes('ShiftLeft') ? 4 : 1.4);
      expect(played.filter((anim) => anim === 'fall' || anim === 'land')).toEqual([]);
    }
  });
});
