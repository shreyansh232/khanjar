// The cell door's bars as their own object (`scene.getObjectByName(CELL_BARS)`): the mission hides it, or
// swings it, when the cell is unlocked. The batch leaves these pieces out (fortKit.ts).
import { Group, type Material, type Scene } from 'three';
import { Batcher, place } from './batch';
import { CELL_BARS } from './fortKit';
import { cellBars } from './fortModel';
import type { MaterialKey } from './materials';
import { UNIT_BOX } from './shapes';

export { CELL_BARS };

export function addCellBars(scene: Scene, materials: Record<MaterialKey, Material>): void {
  const batch = new Batcher();
  for (const { box: [x0, y0, z0, x1, y1, z1], mat, color } of cellBars()) {
    if (mat) batch.add(mat, UNIT_BOX, place((x0 + x1) / 2, y0, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0), { color });
  }
  const group = new Group();
  group.name = CELL_BARS;
  batch.build(group, materials, true);
  group.updateMatrixWorld(true);
  scene.add(group);
}
