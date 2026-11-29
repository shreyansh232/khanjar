// Street-level routing for chasers. The bazaar's ground is a cross: the main street
// (|x| < 4) and the cross lane (|z| < 3). Moving between them goes via the junction.
import type { P2 } from './geometry';

const MAIN_STREET_HALF_WIDTH = 4;
const CROSS_LANE_HALF_WIDTH = 3;
const JUNCTION: P2 = { x: 0, z: 0 };

export type Street = 'main' | 'lane' | 'junction' | 'off';

export function streetOf(p: P2): Street {
  const onMain = Math.abs(p.x) < MAIN_STREET_HALF_WIDTH;
  const onLane = Math.abs(p.z) < CROSS_LANE_HALF_WIDTH;
  if (onMain && onLane) return 'junction';
  if (onMain) return 'main';
  if (onLane) return 'lane';
  return 'off';
}

/**
 * Next point to head for when the straight line to `goal` is blocked.
 * Same street (or anywhere off the cross, e.g. an alley): head straight and let
 * collision sliding do the rest. Different streets: go via the junction first.
 */
export function detourWaypoint(from: P2, goal: P2): P2 {
  const a = streetOf(from);
  const b = streetOf(goal);
  const crossesArms = (a === 'main' && b === 'lane') || (a === 'lane' && b === 'main');
  return crossesArms ? JUNCTION : goal;
}
