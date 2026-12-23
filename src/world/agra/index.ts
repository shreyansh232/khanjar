// Draws the new city: land, river, far shore, and every district's static pieces cut into plots.
import { Group, type Material, type Object3D } from 'three';
import type { MaterialKey } from '../materials';
import { herd } from './beasts';
import { PLOT_TREES } from './edgeRuns';
import { edgeTrees } from './edges';
import { plantCrops } from './crops';
import { farLand, farPlants, fieldCrops } from './fields';
import { farShore } from './farShore';
import { FadingBatcher } from './fading';
import { agraKit } from './registry';
import { suburbTrees } from './suburbs';
import { terrainMesh } from './terrain';
import { plantFar, plantTrees } from './trees';
import { undergrowth } from './undergrowth';
import { riverMesh } from './water';

export async function addAgra(parent: Object3D, materials: Record<MaterialKey, Material>): Promise<void> {
  const city = new Group();
  city.name = 'world:agra';
  const pieces = new FadingBatcher();
  const kit = agraKit();
  kit.draw(pieces);
  await pieces.buildFading(city, materials);
  const trees = [...kit.plants, ...edgeTrees(), ...PLOT_TREES];
  city.add(
    terrainMesh(materials.dirt), await riverMesh(), await farShore(materials.bark), farLand(materials), ...await herd(kit.beasts),
    plantTrees([...trees, ...undergrowth(trees)], materials.bark), plantFar([...farPlants(), ...suburbTrees()], materials.bark), plantCrops(fieldCrops()),
  );
  parent.add(city);
}
