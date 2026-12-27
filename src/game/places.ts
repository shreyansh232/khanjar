// The places the first contract is played in, by name. Everything the level's flow needs to know about where things
// are is here or in world/fortPlan.ts, so the city can be rebuilt around them without touching the rules.
import { CULVERT, FORT_BOUNDS, GATE, INNER_WALL, POSTERN, RAMPART } from '../world/fortLayout';
import { FORT_PLAN } from '../world/fortPlan';
import { SAFEHOUSE } from '../world/layout';

export interface Place { readonly x: number; readonly y: number; readonly z: number }

/** The highest roof at the west end of the bazaar: over the road houses, straight at the qila. */
export const OVERLOOK = { x: -26.4, y: 8, z: -20, radius: 2.6 } as const;
/** The wall that goes up to it: the last house on the west side of the bazaar street, two roofs away. */
export const WAY_UP: Place = { x: -4.2, y: 1.4, z: -32 };
/** Up on it: anywhere on the roof the basket stands on. */
export const onTheHighRoof = ({ x, y, z }: Place): boolean => y > 7.5 && x >= -28 && x <= -16 && z >= -26 && z <= -14;
/** Where the basket with the Qasid's pigeon stands on it. */
export const PIGEON_BASKET: Place = { x: -27.2, y: 8, z: -20.6 };

/** The open ground before the gate. */
export const MAIDAN: Place = { x: -62, y: 0, z: 0 };
/** Past the last house of the road, he is on it. */
export const onTheMaidan = ({ x }: { x: number }): boolean => x < MAIDAN.x + 9;
export const GATE_FRONT: Place = { x: GATE.x + 3, y: 0, z: 0 };
export const INNER_GATE_FRONT: Place = { x: INNER_WALL.x1 + 1.5, y: 0, z: 0 };
/** Sacks against the north wall of the magazine, that came in as part of a load of marble. */
export const SACKS: Place = { x: -113, y: 0, z: 25.2 };
/** The magazine's one door, and whether a spot is inside its walls. */
export const MAGAZINE_DOOR: Place = { x: -116, y: 0, z: 12 };
export const inMagazine = ({ x, z }: { x: number; z: number }): boolean => x > -123 && x < -109 && z > 12 && z < 26;
export const LOFT: Place = { x: SAFEHOUSE.x, y: SAFEHOUSE.y, z: SAFEHOUSE.z };
/** The house on the bazaar street next to the loft's: up its front and over an alley. The loft's own walls have no holds. */
export const WAY_HOME: Place = { x: 4.2, y: 1.4, z: 30.5 };
/** Before the dark hall's east door. */
export const HALL_DOOR: Place = { x: -130.8, y: 0, z: -20 };
/** Higher than this he is not among the rooms on the ground, m. */
const SAME_FLOOR = 3;
/** From the daftar no man need cross the court to the dark hall: the rooms along its west side lead to its back door. */
const WEST_ROOMS = { door: { x: -155, y: 0, z: 9 }, end: { x: -157, y: 0, z: -14 }, hall: { x: -150, y: 0, z: -20 } } as const;

/** Where a man at `at` is to go next on his way to the dark hall. */
export function wayToHall({ x, y, z }: Place): { readonly at: Place; readonly label: string } {
  if (y > SAME_FLOOR) return { at: HALL_DOOR, label: 'The dark hall' };
  if (x < WEST_ROOMS.door.x && z < WEST_ROOMS.end.z) return { at: WEST_ROOMS.hall, label: 'The dark hall' };
  if (x < WEST_ROOMS.door.x && z < -WEST_ROOMS.end.z) return { at: WEST_ROOMS.end, label: 'Through the west rooms' };
  if (x < -146 && z > 6) return { at: WEST_ROOMS.door, label: 'The west rooms' };
  return { at: HALL_DOOR, label: 'The dark hall' };
}
/** Under the roof of the hall without a lamp. */
export const inDarkHall = (p: Place): boolean => {
  const [x0, , z0, x1, y1, z1] = FORT_PLAN.hall.room;
  return p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y < y1;
};

/** What a bird over the qila would pick out: the ways in, and the light over Mukund's desk. */
export const WAYS_IN = {
  gate: { at: { x: GATE.x, y: 0, z: 0 }, label: 'The gate' },
  drain: { at: { x: CULVERT.x, y: 0, z: FORT_BOUNDS.south - 1.5 }, label: 'The drain' },
  wall: { at: { x: -100, y: RAMPART, z: FORT_BOUNDS.north }, label: 'The north wall' },
  postern: { at: { x: POSTERN.x, y: 0, z: FORT_BOUNDS.north + 1 }, label: 'The postern' },
  skylight: { at: { x: FORT_PLAN.daftar.skylight[0], y: FORT_PLAN.daftar.skylight[1], z: FORT_PLAN.daftar.skylight[2] }, label: 'The skylight' },
} as const;
export type WayIn = keyof typeof WAYS_IN;

const { east, west, north, south } = FORT_BOUNDS;

export const insideWalls = ({ x, z }: { x: number; z: number }): boolean => x < east && x > west && z < north && z > south;
/** Past the wall between the outer ward and the palace. */
export const inPalace = (p: { x: number; z: number }): boolean => insideWalls(p) && p.x < INNER_WALL.x0;
/** On the road or the maidan: out of the bazaar, making for the qila. */
export const onTheRoad = ({ x }: { x: number }): boolean => x < -30;

/** Which way someone came in, from where he crossed the curtain. */
export function wayInAt({ x, y, z }: Place): WayIn {
  if (y > RAMPART / 2) return 'wall';
  if (x > east - 6 && Math.abs(z) < GATE.half + 1) return 'gate';
  if (z < south + 6 && Math.abs(x - CULVERT.x) < 3) return 'drain';
  if (z > north - 6 && Math.abs(x - POSTERN.x) < 3) return 'postern';
  return 'wall';
}
