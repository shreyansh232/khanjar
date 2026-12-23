// The city's trees and flowers, written by districts as plain lists and drawn with the grown models of world/plants.ts.
// Districts say "neem" for any broad shade tree of the street; a grove should not be one tree copied, so some of them
// are the second neem, and in walled gardens they are fruit trees.
import type { Group, Material, MeshStandardMaterial } from 'three';
import { plantAll, type Plant } from '../plants';

export type { Species } from '../plants';
export type TreeSpec = Plant;

const BLOOMS: Partial<Record<Plant['species'], readonly number[]>> = { rose: [0xc23a35, 0xd98a94, 0xe9ddcf, 0xa62c48], marigold: [0xe8932a, 0xe6b52f, 0xd96d1f] };
/** Trees beyond the city are drawn, or left out, a wide stretch at a time, metres. */
const FAR_PLOT = 130;

/** A steady number for a place, so the same tree always comes out the same. */
const lot = (p: Plant): number => Math.floor(Math.abs(p.x * 17.3 + p.z * 41.9));

function varied(p: Plant): Plant {
  const blooms = BLOOMS[p.species];
  if (blooms) return { ...p, bloom: blooms[lot(p) % blooms.length] };
  return p.species === 'neem' && lot(p) % 5 < 2 ? { ...p, species: 'neem2' } : p;
}

export const plantTrees = (specs: readonly TreeSpec[], bark: Material): Group => plantAll(specs.map(varied), bark, true);

/** Trees nobody walks up to. `patch` adapts their materials (thinner haze for the far bank). */
export function plantFar(specs: readonly TreeSpec[], bark: Material, patch?: (m: MeshStandardMaterial) => Material): Group {
  return plantAll(specs.map(varied), bark, false, patch, FAR_PLOT);
}
