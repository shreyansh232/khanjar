// Builds every visual in the world: sky and light, ground, buildings, market
// props, planks, the safehouse marker, the fort and its road, and the distant city.
import { Group, type Scene } from 'three';
import type { CollisionWorld } from '../core/collision';
import { addAtmosphere } from '../render/atmosphere';
import { addBackdrop } from './backdrop';
import { Batcher } from './batch';
import { addBuildings } from './buildings';
import { addFort } from './fort';
import { addGround } from './ground';
import { addFortLights } from './fortLights';
import { addCellBars } from './fortCellBars';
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
  addRoofs(batch, collision);
  addSafehouse(batch);
  addStalls(batch, collision);
  addStreetLife(batch, collision);
  addFort(batch);
  const scenery = new Batcher();
  addBackdrop(scenery);

  const world = new Group();
  world.name = 'world';
  batch.build(world, materials, true);
  scenery.build(world, materials, false);
  world.updateMatrixWorld(true);
  scene.add(world);
  addFortLights(scene);
  addCellBars(scene, materials);
}
