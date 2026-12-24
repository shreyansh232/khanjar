// The foot of the curtain wall and its gates as drawn, against what stops a man: rays at knee height into the stone.
import { Group, MeshBasicMaterial, type Material, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { RADIUS } from '../player/body';
import { Batcher } from './batch';
import { addLayoutColliders } from './colliders';
import { addFort } from './fort';
import { GATE, GATEHOUSE, INNER_GATE, INNER_GATEHOUSE, TOWERS, WALLS, type WallSpec } from './fortLayout';
import type { MaterialKey } from './materials';
import { putUp } from './meshes';

interface Spot {
  at: Vector3;
  n: { x: number; z: number };
  name: string;
}

/** How far the drawn stone may stand out past what stops him, m. */
const PROUD = 0.1;

function drawnFort(): Group {
  const materials = new Proxy({} as Record<MaterialKey, Material>, { get: () => new MeshBasicMaterial() });
  const batch = new Batcher();
  batch.plant = () => undefined;
  addFort(batch);
  const fort = new Group();
  putUp(fort, batch.rest(), materials, false);
  fort.updateMatrixWorld(true);
  return fort;
}

/** Either side of each gate's passage, on both faces: the feet of the arch frames. */
function jambs(): Spot[] {
  return ([[GATEHOUSE, GATE.half], [INNER_GATEHOUSE, INNER_GATE.half]] as const).flatMap(([house, half]) =>
    [[house[0], -1], [house[3], 1]].flatMap(([x, side]) => [-1, 1].map((end): Spot => ({
      at: new Vector3(x, 0.4, end * (half + 0.4)), n: { x: side, z: 0 }, name: 'gate',
    }))));
}

/** Points on the face of `w` that looks along `n`, clear of towers, gaps and anything standing against it. */
function samples(world: CollisionWorld, w: WallSpec, n: { x: number; z: number }): Spot[] {
  const along = n.x === 0 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  const [length, half] = n.x === 0 ? [w.w, w.d / 2] : [w.d, w.w / 2];
  const points: Spot[] = [];
  for (let u = -length / 2 + 0.7; u < length / 2; u += 1.9) {
    const at = new Vector3(w.x + n.x * half, 0.4, w.z + n.z * half).addScaledVector(along, u);
    const a = n.x === 0 ? at.x : at.z;
    const gap = w.gaps.some((g) => a > g.from - 1 && a < g.to + 1);
    const tower = TOWERS.some((t) => Math.hypot(at.x - t.x, at.z - t.z) < t.r + 0.5);
    const goods = [0.15, 0.4, 0.8].some((out) => world.solidAt(at.x + n.x * out, at.y, at.z + n.z * out));
    if (!gap && !tower && !goods) points.push({ at, n, name: w.id });
  }
  return points;
}

describe('the foot of the curtain wall and its gates', () => {
  it('stands no farther out than a man can tell, or stops him', () => {
    const world = new CollisionWorld();
    addLayoutColliders(world);
    const fort = drawnFort();
    const spots = [...WALLS.flatMap((w) => w.climbable.flatMap((n) => samples(world, w, n))), ...jambs()];
    const proud = spots.flatMap(({ at, n, name }) => {
      const way = new Vector3(n.x, 0, n.z);
      const ray = new Raycaster(at.clone().addScaledVector(way, RADIUS * 3), way.clone().negate(), 0, RADIUS * 3 + 0.01);
      const hit = ray.intersectObject(fort, true)[0];
      const out = hit ? RADIUS * 3 - hit.distance : 0;
      const stone = at.clone().addScaledVector(way, out - PROUD);
      return out > PROUD && !world.solidAt(stone.x, stone.y, stone.z) ? [`${name} ${at.x.toFixed(1)},${at.z.toFixed(1)} ${out.toFixed(2)}`] : [];
    });
    expect(spots.length).toBeGreaterThan(80);
    expect(proud).toEqual([]);
  }, 60_000);
});
