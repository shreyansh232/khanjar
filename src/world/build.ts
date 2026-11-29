// Builds every visual in the bazaar: sky and light, ground, buildings, market
// props, planks, the safehouse marker and the distant city.
import { Group, type Scene } from 'three';
import type { CollisionWorld } from '../core/collision';
import { addAtmosphere } from '../render/atmosphere';
import { addBackdrop } from './backdrop';
import { Batcher } from './batch';
import { addBuildings } from './buildings';
import { addClimbRoutes } from './climbRouteMeshes';
import { addGround } from './ground';
import { createMaterials } from './materials';
import { addRoofs } from './roofs';
import { addSafehouse } from './safehouse';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';

/**
 * Building and plank colliders already exist (colliders.ts); this only adds
 * colliders for props (stalls, carts).
 */
export async function buildWorld(scene: Scene, collision: CollisionWorld): Promise<void> {
  addAtmosphere(scene);
  const materials = await createMaterials();
  const batch = new Batcher();
  addGround(batch);
  addBuildings(batch);
  addClimbRoutes(batch);
  addRoofs(batch);
  addSafehouse(batch);
  addStalls(batch, collision);
  addStreetLife(batch, collision);
  const scenery = new Batcher();
  addBackdrop(scenery);

  const world = new Group();
  world.name = 'world';
  batch.build(world, materials, true);
  scenery.build(world, materials, false);
  world.updateMatrixWorld(true);
  scene.add(world);
}
