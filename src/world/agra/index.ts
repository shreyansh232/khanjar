// Draws the new city: land, river, far shore, and every district's static pieces cut into plots.
import { Group, type Material, type Object3D } from 'three';
import type { MaterialKey } from '../materials';
import { herd } from './beasts';
import { GHAT_PIPAL } from './ghat';
import { PLOT_TREES } from './edgeRuns';
import { edgeTrees } from './edges';
import { farLand, farPlants, fieldPlants } from './fields';
import { gardenTrees } from './garden';
import { farShore } from './farShore';
import { LANE_PIPAL } from './lanes';
import { mansionPlants } from './mansion';
import { FadingBatcher } from './fading';
import { KATRA_TREES } from './katra';
import { MARBLE_TREES } from './marbleYard';
import { NAKHAS_TREES } from './nakhas';
import { agraKit } from './registry';
import { SARAI_TREES } from './sarai';
import { SQUARE_TREES } from './square';
import { suburbTrees } from './suburbs';
import { terrainMesh } from './terrain';
import { plantTrees, type TreeSpec } from './trees';
import { riverMesh } from './water';

const TREES = (): TreeSpec[] => [
  ...edgeTrees(), ...SQUARE_TREES, ...mansionPlants(), ...NAKHAS_TREES, ...MARBLE_TREES, ...SARAI_TREES, ...KATRA_TREES, ...gardenTrees(), LANE_PIPAL, GHAT_PIPAL,
  ...fieldPlants(), ...farPlants(), ...PLOT_TREES, ...suburbTrees(),
];

export async function addAgra(parent: Object3D, materials: Record<MaterialKey, Material>): Promise<void> {
  const city = new Group();
  city.name = 'world:agra';
  const pieces = new FadingBatcher();
  agraKit().draw(pieces);
  pieces.build(city, materials, true);
  city.add(terrainMesh(materials.dirt), await riverMesh(), farShore(materials), farLand(materials), ...await herd(agraKit().beasts), plantTrees(TREES(), materials.bark, true));
  parent.add(city);
}
