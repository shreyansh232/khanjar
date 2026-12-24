// Builds every visual in the world: sky and light, ground, buildings, market
// props, planks, the safehouse marker, the fort and its road, and the distant city.
import { Group, type Scene } from 'three';
import type { CollisionWorld } from '../core/collision';
import { addAtmosphere } from '../render/atmosphere';
import { addAgra } from './agra';
import { FadingBatcher } from './agra/fading';
import type { GlowSource } from '../render/bounceGrid';
import { gatherStillLight } from '../render/stillLight';
import { addBuildings } from './buildings';
import { flameMesh } from './flames';
import { fountainJets } from './fortCourt';
import { addFort } from './fort';
import { fortKit } from './fortModel';
import { waterJets } from './fountain';
import { addGround } from './ground';
import { addFortLights, lampPositions } from './fortLights';
import { addCellBars } from './fortCellBars';
import { createMaterials } from './materials';
import { loadPlants } from './plants';
import { addRoofs } from './roofs';
import { addSafehouse } from './safehouse';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';

/** Strength of the glow a lamp leaves in the air around it, beside its direct light. */
const LAMP_FILL = 48;

/**
 * Building and plank colliders already exist (colliders.ts); this only adds
 * colliders for props (stalls, carts).
 */
export async function buildWorld(scene: Scene, collision: CollisionWorld): Promise<void> {
  const [atmosphere, materials] = await Promise.all([addAtmosphere(scene), createMaterials(), loadPlants()]);
  const batch = new FadingBatcher();
  addGround(batch);
  addBuildings(batch);
  addRoofs(batch, collision);
  addSafehouse(batch);
  addStalls(batch, collision);
  addStreetLife(batch, collision);
  addFort(batch);

  const world = new Group();
  world.name = 'world';
  await batch.buildFading(world, materials);
  await addAgra(world, materials);
  world.updateMatrixWorld(true);
  // Nothing in it ever moves: spare the renderer a walk through its thousands of nodes every frame.
  world.updateMatrixWorld = () => undefined;
  scene.add(world);
  atmosphere.still = gatherStillLight(world, collision.colliders, lampGlow());
  addFortLights(scene);
  scene.add(flameMesh(fortKit().flames), waterJets(fountainJets()));
  addCellBars(scene, materials);
}

function lampGlow(): GlowSource[] {
  return lampPositions().map(({ at, color }) => ({ at, color: [color.r * LAMP_FILL, color.g * LAMP_FILL, color.b * LAMP_FILL] }));
}
