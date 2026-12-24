// Collision for the fort: the curtain walls, towers and gatehouses (fortLayout.ts) plus every piece of the
// fort kit (buildings, furniture, hall, yard). Masonry is "climbable" so its tops count as roofs (the wall
// walk, the roofs); only the faces listed in fortClimbs.ts carry ledges.
import { Box3, Vector3 } from 'three';
import type { CollisionWorld, Round } from '../core/collision';
import { fortKit } from './fortModel';
import {
  GATE_JAMBS, GATE_LEAVES, GATE_SIDES, GATEHOUSE, INNER_GATEHOUSE, TOWERS, WALLS, towerBoxes, wallBoxes, type BoxSpec,
} from './fortLayout';

export function addFortColliders(world: CollisionWorld): void {
  const add = (b: BoxSpec, climbable: boolean, tag: string, round?: Round): void => {
    world.add(new Box3(new Vector3(b[0], b[1], b[2]), new Vector3(b[3], b[4], b[5])), climbable, tag, round);
  };
  for (const w of WALLS) for (const box of wallBoxes(w)) add(box, true, w.id);
  for (const t of TOWERS) for (const box of towerBoxes(t)) add(box, true, t.id, t);
  add(GATEHOUSE, true, 'fort-gatehouse');
  add(INNER_GATEHOUSE, true, 'fort-gatehouse');
  for (const side of GATE_SIDES) add(side, true, 'fort-gatehouse');
  for (const leaf of GATE_LEAVES) add(leaf, false, 'fort-gate');
  for (const jamb of GATE_JAMBS) add(jamb, false, 'fort-gate-frame');
  for (const p of fortKit().pieces) if (p.hit !== 'none') add(p.box, p.hit === 'roof', p.tag, p.circle);
}
