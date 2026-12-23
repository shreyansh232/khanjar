// Draws the new city: land, river, far shore, and every district's static pieces cut into plots.
import { Group, type Material, type Object3D } from 'three';
import type { MaterialKey } from '../materials';
import { edgeTrees } from './edges';
import { farShore } from './farShore';
import { mansionTrees } from './mansion';
import { FadingBatcher } from './fading';
import { agraKit } from './registry';
import { SQUARE_TREES } from './square';
import { terrainMesh } from './terrain';
import { plantTrees } from './trees';
import { waterMeshes } from './water';

export function addAgra(parent: Object3D, materials: Record<MaterialKey, Material>): void {
  const city = new Group();
  city.name = 'world:agra';
  const pieces = new FadingBatcher();
  agraKit().draw(pieces);
  pieces.build(city, materials, true);
  city.add(terrainMesh(materials.dirt), ...waterMeshes(agraKit().pools), farShore(materials), plantTrees([...edgeTrees(), ...SQUARE_TREES, ...mansionTrees()], true));
  parent.add(city);
}
