import { Group, MeshBasicMaterial, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { addBackdrop } from './backdrop';
import { Batcher } from './batch';
import { addBuildings } from './buildings';
import { addLayoutColliders } from './colliders';
import { clashes, facesOf, places } from './coplanar';
import { addFort } from './fort';
import { addCellBars } from './fortCellBars';
import { addGround } from './ground';
import type { MaterialKey } from './materials';
import { addRoofs } from './roofs';
import { addSafehouse } from './safehouse';
import { Solids } from './solids';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';

/** Overlap smaller than this is a sliver at a joint, not a patch anyone sees, m². */
const SEEN = 0.05;

/** The world as buildWorld draws it, with plain materials that carry their names and no plants. */
function drawn(): { world: Group; solids: Solids } {
  const made = new Map<string, Material>();
  const materials = new Proxy({} as Record<MaterialKey, Material>, {
    get: (_, key: string) => made.get(key) ?? made.set(key, Object.assign(new MeshBasicMaterial(), { name: key, depthWrite: key !== 'dust' })).get(key),
  });
  const solids = new Solids();
  const batcher = (): Batcher => {
    const batch = new Batcher();
    const add = batch.add.bind(batch);
    batch.add = (key, source, matrix, opts) => {
      solids.add(key, source, matrix);
      add(key, source, matrix, opts);
    };
    batch.plant = () => undefined;
    return batch;
  };
  const collision = new CollisionWorld();
  addLayoutColliders(collision);
  const batch = batcher();
  addGround(batch);
  addBuildings(batch);
  addRoofs(batch, collision);
  addSafehouse(batch);
  addStalls(batch, collision);
  addStreetLife(batch, collision);
  addFort(batch);
  const scenery = batcher();
  addBackdrop(scenery);
  const world = new Group();
  batch.build(world, materials, true);
  scenery.build(world, materials, false);
  addCellBars(world as never, materials);
  return { world, solids };
}

describe('the drawn world', () => {
  it('has no two differently painted faces fighting over one plane', () => {
    const { world, solids } = drawn();
    const faces = facesOf(world);
    expect(faces.length).toBeGreaterThan(100_000); // the search would pass on an empty world
    const seen = places(clashes(faces, (point) => solids.has(point))).filter((place) => place.area > SEEN);
    const lines = seen.map((p) => `${p.area.toFixed(2)} m2 at ${p.at.toArray().map((n) => n.toFixed(2)).join(', ')} facing ${p.normal.toArray().map(Math.round).join(',')}: ${p.paints.join(' / ')}`);
    expect(lines).toEqual([]);
  }, 120_000);
});
