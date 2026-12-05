// The bazaar stalls' cloth awnings hang over the street above head height with no collider (a walker passes under
// them), but a lens behind one sees only cloth. The camera treats them as walls it must stay in front of.
import { Box3, Vector3 } from 'three';
import type { Collider } from '../core/collision';
import { STALLS } from '../world/layout';

/** From world/stalls.ts: the stall footprint across the street, the awning's reach beyond it and its height. */
const INNER_X = 2.9;
const OUTER_X = 3.95;
const REACH = 0.6;
const HALF_WIDTH = 1.35;
const BOTTOM = 2.05;
const TOP = 2.9;

/** One box per stall covering its awning and valance. */
export function awningBoxes(): Collider[] {
  return STALLS.map(([x, z]) => {
    const side = Math.sign(x);
    const [x0, x1] = side > 0 ? [INNER_X - REACH, OUTER_X] : [-OUTER_X, -(INNER_X - REACH)];
    return { box: new Box3(new Vector3(x0, BOTTOM, z - HALF_WIDTH), new Vector3(x1, TOP, z + HALF_WIDTH)), climbable: false, tag: 'awning' };
  });
}
