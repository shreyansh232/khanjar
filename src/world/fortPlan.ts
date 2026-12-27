// What the mission reads about the fort: restricted ground, the ways in (gate, postern, culvert), the cells,
// the daftar, the target's route, the garrison's posts and walks, throwing-knife caches, the porters' route and
// the exits to run for. Positions are derived from the layout, so they cannot drift from the buildings.
import { DAFTAR, HALL } from './fortPalaceRooms';
import { CELL_DOOR, KNIFE_CACHE } from './fortWardRooms';
import { CULVERT, FORT_BOUNDS, GATE, POSTERN, RAMPART, THICK, type BoxSpec } from './fortLayout';
import type { Vec2 } from './layout';

export type Vec3 = readonly [x: number, y: number, z: number];
export type PatrolRole = 'guard' | 'archer' | 'brute' | 'agile' | 'havildar';

export interface FortPatrol {
  readonly points: readonly Vec2[];
  readonly level: number;
  readonly role: PatrolRole;
  /** The man who stands at the main gate and stops who comes: he does not walk, and faces this way. */
  readonly sentry?: number;
  /** At each point, how long he stands there, s, and which way he looks; none where he walks on. */
  readonly halts?: readonly ({ readonly face: number; readonly seconds: number } | null)[];
  /** A man of the inner gate, who lets by whoever gives the word. */
  readonly inner?: true;
  /** Zorawar, captain of the gate (game/captain.ts). */
  readonly captain?: boolean;
}

export interface ArcherPost {
  readonly x: number;
  readonly z: number;
  readonly level: number;
  /** Yaw to face: 0 looks north (+z), +PI/2 east, PI south, -PI/2 west. */
  readonly facing: number;
}

const { east: E, west: W, north: N, south: S } = FORT_BOUNDS;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const SOUTH = Math.PI;
const PALACE_ROOF = 7.7;
const WALK_E = E - THICK / 2;
const WALK_N = N - THICK / 2;
const WALK_S = S + THICK / 2;

/** The porters' road: across the maidan, in by the gate, and round to the magazine's door. */
const PORTER_ROUTE: readonly Vec2[] = [[-62, 1.4], [-76, 1.4], [-88, 1.4], [-98, 1.6], [-103, 8.3], [-116, 8.3]];

export const FORT_PLAN = {
  /** Everything inside the curtain, up to the pavilions: the guards read a trespasser here more sharply. */
  restricted: [[W, 0, S, E, RAMPART + 8, N]] as readonly BoxSpec[],
  gate: { x: GATE.x, z: 0 },
  postern: { x: POSTERN.x, z: N, normal: [0, 1] as Vec2 },
  culvert: { from: [CULVERT.x, S - 1.5] as Vec2, to: [CULVERT.x, S + THICK + 1.5] as Vec2 },
  cells: {
    door: [CELL_DOOR.x, CELL_DOOR.z] as Vec2,
    inside: [[-85, -17.5], [-80, -17.7], [-82.6, -16.3]] as readonly Vec2[],
  },
  daftar: {
    room: DAFTAR.room as BoxSpec,
    desk: DAFTAR.desk as Vec2,
    chest: [DAFTAR.chest[0], DAFTAR.chest[1] + 0.62, DAFTAR.chest[2]] as Vec3,
    backDoor: DAFTAR.backDoor as Vec2,
    skylight: DAFTAR.skylight as Vec3,
  },
  hall: { room: HALL.room as BoxSpec, seat: HALL.seat as Vec2 },
  /** The round of the man in Mukund's coat, within the daftar: before the desk, the shelf of scrolls, the way to the door and back. */
  targetRoute: [[-157.8, 20.9], [-161.9, 20.2], [-160.4, 17], [-154, 17]] as readonly Vec2[],
  /** Where Mukund runs when he sees a fight, whichever is farther from it: the inner gate, or back to his desk. */
  targetRefuge: [[-127, 0], [-156, 21]] as readonly Vec2[],
  patrols: [
    { points: [[-70.5, -4.5], [-70.5, -11]], level: 0, role: 'guard' },
    // At the north jamb of the gate, clear of the porters who pass him two abreast.
    { points: [[-72.6, 2.9], [-72.6, 2.9]], level: 0, role: 'guard', sentry: EAST },
    { points: [[WALK_E, -20], [WALK_E, 20]], level: RAMPART, role: 'archer' },
    { points: [[-84, WALK_N], [-118, WALK_N]], level: RAMPART, role: 'havildar' },
    { points: [[-94, -9], [-94, 9], [-122, 9], [-122, -9]], level: 0, role: 'guard' },
    { points: [[-100, WALK_S], [-146, WALK_S]], level: RAMPART, role: 'agile' },
    // Before the inner gate, then behind it: these two take the word.
    { points: [[-122, -3.4], [-122, 3.4]], level: 0, role: 'guard', inner: true },
    { points: [[-131, -3.4], [-131, 3.4]], level: 0, role: 'brute', inner: true, captain: true },
    { points: [[-140, 6.5], [-140, -6.5], [-150, -6.5], [-150, 6.5]], level: 0, role: 'brute' },
    // Along the arcade before the daftar: at its east end he looks out over the court a while, his back to the daftar's door.
    { points: [[-146, 12.9], [-134, 12.9]], level: 0, role: 'guard', halts: [null, { face: EAST, seconds: 13 }] },
    { points: [[-98.5, -9.5], [-106, -9.5]], level: 0, role: 'guard' },
    { points: [[-150, WALK_N], [-120, WALK_N]], level: RAMPART, role: 'archer' },
  ] as readonly FortPatrol[],
  archerPosts: [
    { x: GATE.x, z: 0, level: RAMPART, facing: EAST },
    { x: E - THICK / 2, z: N - THICK / 2 - 1, level: RAMPART, facing: EAST },
    { x: E - THICK / 2, z: S + THICK / 2 + 1, level: RAMPART, facing: EAST },
    { x: W + THICK / 2, z: N - THICK / 2, level: RAMPART, facing: WEST },
    { x: -140, z: 22, level: PALACE_ROOF, facing: SOUTH },
    { x: -158, z: -10, level: 6, facing: EAST },
  ] as readonly ArcherPost[],
  knifeCaches: [
    [KNIFE_CACHE.x, 0.2, KNIFE_CACHE.z - 0.9],
    [-84.8, 0.9, -21.2],
  ] as readonly Vec3[],
  /** The freed prisoners' run: out through the gate and down the road. */
  breakoutRoute: [[GATE.x - 2, 1], [GATE.x + 12, 4], [GATE.x + 28, 0]] as readonly Vec2[],
  /** Porters carry sacks from the maidan through the gate to the magazine door and back. */
  // Two abreast and a body wide: clear of the cart and the lamp post. It ends in front of the magazine, not in its door:
  // those behind a turning group stand beyond the end of the road, which the door has no room for.
  porterRoute: PORTER_ROUTE,
  /** Where a man under a load is nothing to look at: that road, from its end on into the inner gate, and round or into the hall. */
  porterGround: [...PORTER_ROUTE, [-119.5, 7], [-121.5, 4], [-121.5, 0], [-125, 0], [-121.5, 0], [-121.5, -4], [-119.5, -7], [-104, -7], [-98, 1.6], [-116, 0]] as readonly Vec2[],
  safeExits: [[GATE.x + 8, 0], [POSTERN.x, N + 3], [CULVERT.x, S - 3], [W - 4, 10], [-100, N + 4], [-100, S - 4]] as readonly Vec2[],
};
