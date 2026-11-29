// Visible handholds for every climb route: a weathered timber post fixed to the wall,
// with a projecting stone corbel at each hold and a carved bracket under the roof edge.
// Reading the wall should tell the player exactly where it can be climbed.
import { Color, Matrix4 } from 'three';
import type { Batcher } from './batch';
import { CLIMB_ROUTES, holdHeights, type ClimbRoute } from './climbRoutes';
import { UNIT_BOX } from './shapes';

const POST = { width: 0.16, depth: 0.1 };
const CORBEL = { width: 0.46, height: 0.11, depth: 0.2 };
const TIMBER = new Color(0.42, 0.3, 0.2);
const STONE = new Color(0.86, 0.78, 0.66);

export function addClimbRoutes(batch: Batcher): void {
  for (const route of CLIMB_ROUTES) addRoute(batch, route);
}

function addRoute(batch: Batcher, r: ClimbRoute): void {
  const bottom = 1.1;
  addBox(batch, 'wood', r, POST.width, r.top - bottom, POST.depth, bottom, POST.depth / 2, TIMBER);
  for (const hand of [...holdHeights(r), r.top - 0.05]) {
    addBox(batch, 'sandstone', r, CORBEL.width, CORBEL.height, CORBEL.depth, hand - CORBEL.height, CORBEL.depth / 2, STONE);
  }
}

/**
 * Adds a box against the route's wall: `across` wide along the wall, `tall` high from `y`,
 * `deep` out from the face, its centre `out` metres from the face.
 */
function addBox(
  batch: Batcher, key: 'wood' | 'sandstone', r: ClimbRoute,
  across: number, tall: number, deep: number, y: number, out: number, color: Color,
): void {
  const alongX = r.normal.x === 0;
  const sx = alongX ? across : deep;
  const sz = alongX ? deep : across;
  const m = new Matrix4().makeScale(sx, tall, sz);
  m.setPosition(r.x + r.normal.x * out, y, r.z + r.normal.z * out);
  batch.add(key, UNIT_BOX, m, { color, worldUV: true });
}
