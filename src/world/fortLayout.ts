// The fort west of the bazaar: a red sandstone curtain wall with round bastions, a gatehouse facing the
// road from the bazaar, stairs up to a continuous rampart walk, and an arcaded hall in the courtyard.
// Single source of truth for its geometry: colliders, ledges, visuals and guard routes all read this.
// Every masonry top sits at RAMPART, so the wall walk runs unbroken over towers and gate.
import type { BuildingSpec, Vec2 } from './layout';

/** Height of the wall walk (curtain walls, bastion tops and the gatehouse roof). */
export const RAMPART = 10;
const THICK = 4;
/** Outer faces of the curtain walls. */
export const FORT_BOUNDS = { east: -74, west: -128, north: 30, south: -30 } as const;
const { east: E, west: W, north: N, south: S } = FORT_BOUNDS;
/** The gate passage through the east wall (|z| < half), and the underside of the gatehouse above it. */
export const GATE = { x: E - THICK / 2, half: 3, soffit: 6.5 } as const;

/** Round towers: corner bastions and the two towers flanking the gate. */
export interface TowerSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly r: number;
  /** Corner bastions carry a chhatri pavilion on top. */
  readonly pavilion: boolean;
}

const CORNER_R = 5;
const GATE_R = 3.4;
export const TOWERS: readonly TowerSpec[] = [
  { id: 'ft-ne', x: E - THICK / 2, z: N - THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-se', x: E - THICK / 2, z: S + THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-nw', x: W + THICK / 2, z: N - THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-sw', x: W + THICK / 2, z: S + THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-gn', x: E - THICK / 2, z: GATE.half + GATE_R, r: GATE_R, pavilion: false },
  { id: 'ft-gs', x: E - THICK / 2, z: -GATE.half - GATE_R, r: GATE_R, pavilion: false },
];

/**
 * Curtain wall runs between the towers, as building-like boxes so the ledge system can use them.
 * `climbable` is the outward normal of the face that carries string courses (the inner faces are
 * reached by the stairs instead).
 */
export interface WallSpec extends BuildingSpec {
  readonly climbable: { readonly x: number; readonly z: number };
}

function wall(id: string, x0: number, x1: number, z0: number, z1: number, nx: number, nz: number): WallSpec {
  return {
    id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: RAMPART, style: 'sandstone',
    climbable: { x: nx, z: nz },
  };
}

const GATE_TOWER_EDGE = GATE.half + GATE_R * 2;
const CORNER_EDGE = N - THICK / 2 - CORNER_R * 0.8;
export const WALLS: readonly WallSpec[] = [
  wall('fw-en', E - THICK, E, GATE_TOWER_EDGE - 0.6, CORNER_EDGE, 1, 0),
  wall('fw-es', E - THICK, E, -CORNER_EDGE, -GATE_TOWER_EDGE + 0.6, 1, 0),
  wall('fw-n', W + THICK / 2 + CORNER_R * 0.8, E - THICK / 2 - CORNER_R * 0.8, N - THICK, N, 0, 1),
  wall('fw-s', W + THICK / 2 + CORNER_R * 0.8, E - THICK / 2 - CORNER_R * 0.8, S, S + THICK, 0, -1),
  wall('fw-w', W, W + THICK, -CORNER_EDGE, CORNER_EDGE, -1, 0),
];

/** Axis-aligned box: [minX, minY, minZ, maxX, maxY, maxZ]. */
export type BoxSpec = readonly [number, number, number, number, number, number];

/** Three overlapping boxes approximate a round tower in a world of axis-aligned colliders. */
export function towerBoxes(t: TowerSpec): BoxSpec[] {
  const long = t.r * 0.97;
  const short = t.r * 0.42;
  const square = t.r * 0.74;
  return [[long, short], [short, long], [square, square]].map(
    ([hx, hz]): BoxSpec => [t.x - hx, 0, t.z - hz, t.x + hx, RAMPART, t.z + hz],
  );
}

/** The gatehouse over the passage: walkable on top, open below. */
export const GATEHOUSE: BoxSpec = [E - THICK, GATE.soffit, -GATE.half, E, RAMPART, GATE.half];

/** Flights of steps against the inner faces of the north and south walls, rising westward to the walk. */
export const STAIR = { rise: 0.4, tread: 0.5, width: 2.5, startX: E - THICK - 10 } as const;
const STEP_COUNT = Math.round(RAMPART / STAIR.rise);

export function stairSteps(): BoxSpec[] {
  const steps: BoxSpec[] = [];
  for (const side of [1, -1]) {
    const inner = side * (N - THICK);
    const [z0, z1] = side > 0 ? [inner - STAIR.width, inner] : [inner, inner + STAIR.width];
    for (let i = 1; i <= STEP_COUNT; i++) {
      const x1 = STAIR.startX - STAIR.tread * (i - 1);
      steps.push([x1 - STAIR.tread, 0, z0, x1, STAIR.rise * i, z1]);
    }
  }
  return steps;
}

/** Masonry lining the passage, between the gate towers' curves. */
export const GATE_SIDES: readonly BoxSpec[] = [1, -1].map(
  (side): BoxSpec => {
    const [z0, z1] = side > 0 ? [GATE.half, GATE.half + 1.5] : [-GATE.half - 1.5, -GATE.half];
    return [E - THICK, 0, z0, E, RAMPART, z1];
  },
);

/** Wooden gate leaves, swung open against the passage sides. */
export const GATE_LEAVES: readonly BoxSpec[] = [1, -1].map(
  (side): BoxSpec => {
    const z = side * (GATE.half - 0.15);
    return [E - THICK + 0.3, 0, z - 0.1, E - 0.5, 5.2, z + 0.1];
  },
);

/** The arcaded hall in the courtyard: a two-step plinth, a ring of columns and a flat roof. */
export const HALL = { x: -106, z: 0, w: 18, d: 11, plinth: 0.88, columnTop: 6.2, roof: 0.6, column: 0.6 } as const;

/** Column centres around the hall's edge. */
export function hallColumns(): Vec2[] {
  const { x, z, w, d } = HALL;
  const out: Vec2[] = [];
  const alongX = 7;
  const alongZ = 4;
  for (let i = 0; i < alongX; i++) {
    const cx = x - w / 2 + (w * i) / (alongX - 1);
    out.push([cx, z - d / 2], [cx, z + d / 2]);
  }
  for (let i = 1; i < alongZ; i++) {
    const cz = z - d / 2 + (d * i) / alongZ;
    out.push([x - w / 2, cz], [x + w / 2, cz]);
  }
  return out;
}

/** Shade trees: the four quarters of the courtyard garden, the maidan before the gate, the open ground behind the road houses. */
export const TREES: readonly Vec2[] = [
  [-88, -16], [-88, 16], [-118, -17], [-118, 17],
  [-63, -14], [-66, 17], [-61, 31], [-65, -33], [-131, -38], [-131, 38],
  [-40, 36], [-52, -36], [-33, -37], [-47, 38],
];

/** Guard routes inside and on the fort; `level` is the height they walk at. */
export interface PatrolSpec {
  readonly points: readonly Vec2[];
  readonly level: number;
}

const WALK_E = E - THICK / 2;
export const FORT_PATROLS: readonly PatrolSpec[] = [
  { points: [[-70.5, -4.5], [-70.5, -11]], level: 0 },
  { points: [[-70.5, 4.5], [-70.5, 11]], level: 0 },
  { points: [[WALK_E, -20], [WALK_E, 20]], level: RAMPART },
  { points: [[-84, N - THICK / 2], [-118, N - THICK / 2]], level: RAMPART },
  { points: [[-90, -8], [-90, 8], [-96, 9], [-118, 9], [-118, -9], [-96, -9]], level: 0 },
];
