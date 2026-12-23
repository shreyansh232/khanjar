// The new city in one place: every district's houses, great buildings, bank and edges gathered once, so what is drawn,
// what is solid, what can be climbed and what the mini-map shows all come from the same list.
import { Box3, Vector3 } from 'three';
import type { CollisionWorld } from '../../core/collision';
import { CityKit, type ClimbFace } from './cityKit';
import { addCoveredWays } from './coveredWays';
import { addEdges } from './edges';
import { addFields } from './fields';
import { addGarden } from './garden';
import { addGhat } from './ghat';
import { addGreenery } from './greenery';
import { addLanes } from './lanes';
import { addMansion } from './mansion';
import { addMosque } from './mosque';
import { addKatra } from './katra';
import { addMarbleYard } from './marbleYard';
import { addNakhas } from './nakhas';
import { addPlanks } from './planks';
import { addSarai } from './sarai';
import { addSquare } from './square';
import { addSheds } from './sheds';
import { addStrand } from './strand';
import { AGRA_HOUSES } from './districts';
import { houseFaces } from './houseFaces';
import { addHouses } from './houses';
import { addWaterside } from './waterside';
import { OUTWARD, footprint } from './types';

let kit: CityKit | null = null;

/** Everything that is not a plain house. Built once; colliders, ledges and visuals read it. */
export function agraKit(): CityKit {
  if (kit) return kit;
  const k = new CityKit();
  addHouses(k);
  addWaterside(k);
  addEdges(k);
  addMosque(k);
  addSquare(k);
  addMansion(k);
  addGhat(k);
  addStrand(k);
  addNakhas(k);
  addMarbleYard(k);
  addSarai(k);
  addKatra(k);
  addGarden(k);
  addFields(k);
  addPlanks(k);
  addCoveredWays(k);
  addSheds(k);
  addLanes(k);
  addGreenery(k);
  kit = k;
  return k;
}

/** Every face of the new city that carries handholds (ledges.ts turns them into rows). */
export function agraClimbs(): ClimbFace[] {
  const houses = AGRA_HOUSES.flatMap((h) => houseFaces(h).flatMap((f): ClimbFace[] =>
    f.kind === 'street' || f.kind === 'lane' ? [{ spec: f.building, normal: OUTWARD[f.side], width: f.width, kind: f.kind }] : []));
  return [...houses, ...agraKit().climbs];
}

export function addAgraColliders(world: CollisionWorld): void {
  for (const h of AGRA_HOUSES) {
    const [x0, z0, x1, z1] = footprint(h);
    world.add(new Box3(new Vector3(x0, 0, z0), new Vector3(x1, h.h, z1)), true, h.id);
  }
  for (const p of agraKit().pieces) {
    if (p.hit === 'none') continue;
    const [x0, y0, z0, x1, y1, z1] = p.box;
    world.add(new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)), p.hit === 'roof', p.tag);
  }
}
