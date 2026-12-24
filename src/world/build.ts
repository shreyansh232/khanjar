// Builds every visual in the world: sky and light, ground, buildings, market
// props, planks, the safehouse marker, the fort and its road, and the distant city.
import { Group, type Scene } from 'three';
import type { CollisionWorld } from '../core/collision';
import { breaks } from '../loading/frames';
import { addAtmosphere } from '../render/atmosphere';
import { addAgra } from './agra';
import type { GlowSource } from '../render/bounceGrid';
import { gatherStillLight } from '../render/stillLight';
import { agraKit } from './agra/registry';
import { NoBatch } from './batch';
import { flameMesh } from './flames';
import { fountainJets } from './fortCourt';
import { fortKit } from './fortModel';
import { waterJets } from './fountain';
import { addFortLights, lampPositions } from './fortLights';
import { addCellBars } from './fortCellBars';
import { createMaterials, farTownMaterial } from './materials';
import { loadPlants } from './plants';
import { addRoofs } from './roofs';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';
import { askForTown, raise } from './town';

/** Strength of the glow a lamp leaves in the air around it, beside its direct light. */
const LAMP_FILL = 48;

/**
 * Building and plank colliders already exist (colliders.ts); this only adds
 * colliders for props (stalls, carts).
 */
export async function buildWorld(scene: Scene, collision: CollisionWorld): Promise<void> {
  const pause = breaks();
  const cut = Promise.all([askForTown('bazaar'), askForTown('city'), askForTown('beyond')]);
  addSolids(collision);
  const [atmosphere, materials, far, [bazaar, city, beyond]] = await Promise.all([addAtmosphere(scene), createMaterials(), farTownMaterial(), cut, loadPlants()]);

  const world = new Group();
  world.name = 'world';
  await raise(world, bazaar, materials, far, pause);
  await raise(world, city, materials, far, pause);
  await addAgra(world, beyond.rest, materials, far, pause);
  await pause();
  world.updateMatrixWorld(true);
  // Nothing in it ever moves: spare the renderer a walk through its thousands of nodes every frame.
  world.updateMatrixWorld = () => undefined;
  scene.add(world);
  atmosphere.still = gatherStillLight(world, collision.colliders, lampGlow());
  addFortLights(scene);
  scene.add(flameMesh([...fortKit().flames, ...agraKit().flames]), waterJets(fountainJets()));
  addCellBars(scene, materials);
}

/** What stands on roofs and in the bazaar's street and stops him. How it looks comes from the worker, which runs the same makers. */
function addSolids(collision: CollisionWorld): void {
  const unseen = new NoBatch();
  addRoofs(unseen, collision);
  addStalls(unseen, collision);
  addStreetLife(unseen, collision);
}

function lampGlow(): GlowSource[] {
  return lampPositions().map(({ at, color }) => ({ at, color: [color.r * LAMP_FILL, color.g * LAMP_FILL, color.b * LAMP_FILL] }));
}
