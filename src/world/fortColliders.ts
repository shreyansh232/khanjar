// Collision for the fort: masonry is "climbable" so its tops count as roofs (the wall walk), though only
// the curtain walls' outer faces carry ledges (ledges.ts). Steps, columns and gate leaves are plain props.
import { Box3, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import {
  TREES, GATE_LEAVES, GATE_SIDES, GATEHOUSE, HALL, RAMPART, TOWERS, WALLS, hallColumns, stairSteps, towerBoxes, type BoxSpec,
} from './fortLayout';

/** The chhatri on each corner bastion, at its scale: deck, and pillars this far from the centre (roofs.ts). */
export const PAVILION = { scale: 2.2, pillar: 0.65, pillarSize: 0.14, height: 1.35 } as const;
const TRUNK = 0.5;

export function addFortColliders(world: CollisionWorld): void {
  const add = (b: BoxSpec, climbable: boolean, tag: string): void => {
    world.add(new Box3(new Vector3(b[0], b[1], b[2]), new Vector3(b[3], b[4], b[5])), climbable, tag);
  };
  for (const w of WALLS) add([w.x - w.w / 2, 0, w.z - w.d / 2, w.x + w.w / 2, w.h, w.z + w.d / 2], true, w.id);
  for (const t of TOWERS) {
    for (const box of towerBoxes(t)) add(box, true, t.id);
    if (t.pavilion) addPavilionPillars(t.x, t.z, add);
  }
  add(GATEHOUSE, true, 'fort-gatehouse');
  for (const side of GATE_SIDES) add(side, true, 'fort-gatehouse');
  for (const leaf of GATE_LEAVES) add(leaf, false, 'fort-gate');
  for (const step of stairSteps()) add(step, false, 'fort-stair');
  addHall(add);
  for (const [x, z] of TREES) add([x - TRUNK / 2, 0, z - TRUNK / 2, x + TRUNK / 2, 4, z + TRUNK / 2], false, 'tree');
}

type Add = (b: BoxSpec, climbable: boolean, tag: string) => void;

function addPavilionPillars(x: number, z: number, add: Add): void {
  const { scale, pillar, pillarSize, height } = PAVILION;
  const half = (pillarSize * scale) / 2;
  const top = RAMPART + height * scale;
  const deck = (1.7 * scale) / 2;
  add([x - deck, RAMPART, z - deck, x + deck, RAMPART + 0.18 * scale, z + deck], false, 'fort-pavilion');
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = x + sx * pillar * scale;
      const pz = z + sz * pillar * scale;
      add([px - half, RAMPART, pz - half, px + half, top, pz + half], false, 'fort-pavilion');
    }
  }
}

/** Two 0.44 m steps up to the plinth, columns, and a roof slab on them. */
function addHall(add: Add): void {
  const { x, z, w, d, plinth, columnTop, roof, column } = HALL;
  const step = plinth / 2;
  add([x - w / 2 - 2, 0, z - d / 2 - 2, x + w / 2 + 2, step, z + d / 2 + 2], false, 'fort-hall');
  add([x - w / 2 - 1.2, 0, z - d / 2 - 1.2, x + w / 2 + 1.2, plinth, z + d / 2 + 1.2], false, 'fort-hall');
  const c = column / 2;
  for (const [cx, cz] of hallColumns()) add([cx - c, plinth, cz - c, cx + c, columnTop, cz + c], false, 'fort-hall');
  add([x - w / 2 - 0.6, columnTop, z - d / 2 - 0.6, x + w / 2 + 0.6, columnTop + roof, z + d / 2 + 0.6], true, 'fort-hall');
}
