// Draws what the city stands on and what grows and lives in it: land, river, far shore, herds and trees. Its buildings are in town.ts.
import { Group, Mesh, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import type { Rest } from '../batch';
import type { Remainder } from '../cutTown';
import { letGoOfLooks } from '../lean';
import type { MaterialKey } from '../materials';
import { herd } from './beasts';
import { birds } from './birds';
import { PLOT_TREES } from './edgeRuns';
import { edgeTrees } from './edges';
import { plantCrops } from './crops';
import { thinHaze } from './farMaterials';
import { farPlants, fieldCrops } from './fields';
import { plantBank } from './farShore';
import { agraKit } from './registry';
import { suburbTrees } from './suburbs';
import { terrainMesh } from './terrain';
import { plantFar, plantTrees } from './trees';
import { undergrowth } from './undergrowth';
import { riverMesh } from './water';

export async function addAgra(parent: Object3D, beyond: Remainder, materials: Record<MaterialKey, Material>, far: MeshStandardMaterial, pause: () => Promise<void>): Promise<void> {
  const city = new Group();
  city.name = 'world:agra';
  const { beasts, plants } = agraKit();
  const trees = [...plants, ...edgeTrees(), ...PLOT_TREES];
  const makers: readonly (() => Object3D | Promise<Object3D>)[] = [
    () => terrainMesh(materials.dirt), riverMesh, () => new Mesh(letGoOfLooks(beyond.painted!), thinHaze(far)), () => plantFar(plantBank(), materials.bark, thinHaze), () => country(beyond, materials), () => herd(beasts), birds,
    () => plantTrees([...trees, ...undergrowth(trees)], materials.bark), () => plantFar([...farPlants(), ...suburbTrees()], materials.bark), () => plantCrops(fieldCrops()),
  ];
  for (const make of makers) {
    await pause();
    city.add(await make());
  }
  parent.add(city);
}

/** The land outside the walls: shadows of the city fall on it, and it casts none. */
function country({ merged }: Rest, materials: Record<MaterialKey, Material>): Group {
  const group = new Group();
  for (const { key, shape } of merged) {
    const mesh = new Mesh(letGoOfLooks(shape), materials[key]);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
