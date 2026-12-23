// Draws the new city: land, river, far shore, and every district's static pieces cut into plots.
import { Group, type Material, type Object3D } from 'three';
import type { MaterialKey } from '../materials';
import { herd } from './beasts';
import { edgeTrees } from './edges';
import { farShore } from './farShore';
import { mansionTrees } from './mansion';
import { FadingBatcher } from './fading';
import { KATRA_TREES } from './katra';
import { MARBLE_TREES } from './marbleYard';
import { NAKHAS_TREES } from './nakhas';
import { agraKit } from './registry';
import { SARAI_TREES } from './sarai';
import { SQUARE_TREES } from './square';
import { terrainMesh } from './terrain';
import { plantTrees, type TreeSpec } from './trees';
import { riverMesh } from './water';

const TREES = (): TreeSpec[] => [
  ...edgeTrees(), ...SQUARE_TREES, ...mansionTrees(), ...NAKHAS_TREES, ...MARBLE_TREES, ...SARAI_TREES, ...KATRA_TREES,
];

export async function addAgra(parent: Object3D, materials: Record<MaterialKey, Material>): Promise<void> {
  const city = new Group();
  city.name = 'world:agra';
  const pieces = new FadingBatcher();
  agraKit().draw(pieces);
  pieces.build(city, materials, true);
  city.add(terrainMesh(materials.dirt), await riverMesh(), farShore(materials), ...await herd(agraKit().beasts), plantTrees(TREES(), true));
  parent.add(city);
}
