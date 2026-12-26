// Where the clerk of the passes goes: from the sarai gate through the bazaar into the mohalla, to the yard of the
// merchant's haveli where his runner waits. World x, z (+x west, +z north).
import type { Road } from '../ai/quarry';
import type { Vec2 } from '../world/layout';

/** Facing angles: 0 faces north, π/2 west. */
const WEST = Math.PI / 2;
const SOUTH = Math.PI;
const EAST = -Math.PI / 2;

export const SARAI_GATE: Vec2 = [29.5, 2.2];
/** In the yard: the clerk, the runner on his bale, and the foot and top of the wall the runner leaves by. */
export const COURT = {
  clerk: [-22.8, -91.5] as Vec2,
  runner: [-25.9, -92.8] as Vec2,
  seat: 0.72,
  wallFoot: [-25.9, -94.55] as Vec2,
  roof: { y: 7.8, z: -95.4 },
} as const;
/** He counts with his back to the passage, the only way in on foot. */
export const COUNTING = SOUTH;
/** Outside the passage into the yard, facing in: where a man goes on from who fell in there. */
export const COURT_DOOR = { at: { x: -23, y: 0, z: -79.5 }, yaw: SOUTH } as const;
/** Where a chase is gone on from: in the yard, looking up at the roof the runner stands on. */
export const CHASE_FROM = { at: { x: -23.6, y: 0, z: -90 }, yaw: SOUTH } as const;

const facing = ([x, z]: Vec2, [tx, tz]: Vec2): number => Math.atan2(tx - x, tz - z);

export const CLERK_ROAD: Road = {
  waypoints: [
    { at: SARAI_GATE },
    { at: [26, 0.2] },
    // The crossing. Until here he minds nobody: whoever has just heard of him is let be, until he has walked past.
    { at: [2.5, 0], heeds: 'behind' },
    // A stall. From here on he minds anybody, behind him or not.
    { at: [1.7, -15.8], stop: WEST, heeds: 'anyone' },
    { at: [0.5, -30], look: true },
    // The bend where the bazaar runs into the mohalla.
    { at: [0, -44], stop: WEST },
    { at: [0.5, -61.5] },
    { at: [-10, -62.5], look: true },
    { at: [-24, -64.5] },
    // The mohalla well.
    { at: [-29.3, -67], stop: facing([-29.3, -67], [-34, -70]) },
    { at: [-24.5, -77], look: true },
    { at: [-23, -80] },
    { at: [-23, -86.5] },
    { at: COURT.clerk },
  ],
  doorways: [
    [20, 2.6], [10, -2.6], [2.9, 2.9], [3.6, -10], [3.6, -20], [-3.6, -33], [3.4, -41], [-2.6, -53], [-6, -59.6], [-17, -61], [-28, -60],
    [-24.5, -79.8], [-21, -79.8], [-24.5, -94.2], [-19.5, -93.8],
  ],
  endFacing: facing(COURT.clerk, COURT.runner),
};

/** At the gate with his sherbet he looks down the lane. */
export const AT_THE_GATE = EAST;
