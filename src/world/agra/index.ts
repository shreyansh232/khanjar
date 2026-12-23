// Draws the new city: land, river, far shore, and every district's static pieces cut into plots.
import { Group, type Material, type Object3D } from 'three';
import type { MaterialKey } from '../materials';
import { edgeTrees } from './edges';
import { farShore } from './farShore';
import { PlotBatcher } from './plots';
import { agraKit } from './registry';
import { terrainMesh } from './terrain';
import { plantTrees } from './trees';
import { riverMesh } from './water';

export function addAgra(parent: Object3D, materials: Record<MaterialKey, Material>): void {
  const city = new Group();
  city.name = 'world:agra';
  const pieces = new PlotBatcher();
  agraKit().draw(pieces);
  pieces.build(city, materials, true);
  city.add(terrainMesh(materials.dirt), riverMesh(), farShore(materials), plantTrees(edgeTrees(), true));
  parent.add(city);
}
