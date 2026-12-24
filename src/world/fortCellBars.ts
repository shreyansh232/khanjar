// The cell door's bars as their own object (`scene.getObjectByName(CELL_BARS)`): the mission hides it, or
// swings it, when the cell is unlocked. The batch leaves these pieces out (fortKit.ts).
import { Group, type Material, type Scene } from 'three';
import { Batcher, place } from './batch';
import { CELL_BARS, FITTINGS_SUFFIX, type Piece } from './fortKit';
import { cellBars, doorFittings } from './fortModel';
import type { MaterialKey } from './materials';
import { putUp } from './meshes';
import { UNIT_BOX } from './shapes';

export { CELL_BARS };

/** Doors whose leaf fittings are drawn as their own object, `scene.getObjectByName('<tag>.fittings')`. */
export const FITTED_DOORS = ['fort-postern'] as const;

function group(name: string, pieces: Piece[], materials: Record<MaterialKey, Material>): Group {
  const batch = new Batcher();
  for (const { box: [x0, y0, z0, x1, y1, z1], mat, color } of pieces) {
    if (mat) batch.add(mat, UNIT_BOX, place((x0 + x1) / 2, y0, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0), { color });
  }
  const g = new Group();
  g.name = name;
  putUp(g, batch.rest(), materials, true);
  g.updateMatrixWorld(true);
  return g;
}

/** Adds the cell bars group and each fitted door's fittings group to the scene. */
export function addCellBars(scene: Scene, materials: Record<MaterialKey, Material>): void {
  scene.add(group(CELL_BARS, cellBars(), materials));
  for (const tag of FITTED_DOORS) scene.add(group(`${tag}${FITTINGS_SUFFIX}`, doorFittings(tag), materials));
}
