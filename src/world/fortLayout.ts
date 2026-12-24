// The fort's shell: a red sandstone curtain wall round two compounds — the outer ward by the gate and the
// qiladar's palace behind its own wall to the west — with round bastions, a gatehouse on each gate,
// stairs to a continuous rampart walk, a postern and a drain culvert. Buildings inside live in fortBlocks.ts.
// Every masonry top sits at RAMPART, so the wall walk runs unbroken over towers and gates.
import type { BuildingSpec, Vec2 } from './layout';

/** Height of the wall walk (curtain walls, bastion tops and the gatehouse roofs). */
export const RAMPART = 14;
export const THICK = 4;
/** Outer faces of the curtain walls. */
export const FORT_BOUNDS = { east: -74, west: -168, north: 30, south: -30 } as const;
const { east: E, west: W, north: N, south: S } = FORT_BOUNDS;
/** The main gate passage through the east wall (|z| < half), and the underside of the gatehouse above it. */
export const GATE = { x: E - THICK / 2, half: 3, soffit: 8 } as const;
/** The wall between the outer ward and the palace, with its own, narrower gate. */
export const INNER_WALL = { x0: -128, x1: -124 } as const;
export const INNER_GATE = { x: (INNER_WALL.x0 + INNER_WALL.x1) / 2, half: 2.5, soffit: 6 } as const;
/** Doors cut through the curtain: the postern in the north wall and the culvert under the south wall. */
export const POSTERN = { x: -135.2, half: 0.8, top: 2.7 } as const;
export const CULVERT = { x: -103.5, half: 0.8, top: 1.9 } as const;

/** Axis-aligned box: [minX, minY, minZ, maxX, maxY, maxZ]. */
export type BoxSpec = readonly [number, number, number, number, number, number];

/** Round towers: corner bastions, the inner wall's ends and the two towers flanking the gate. */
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
const IX = (INNER_WALL.x0 + INNER_WALL.x1) / 2;
export const TOWERS: readonly TowerSpec[] = [
  { id: 'ft-ne', x: E - THICK / 2, z: N - THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-se', x: E - THICK / 2, z: S + THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-nw', x: W + THICK / 2, z: N - THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-sw', x: W + THICK / 2, z: S + THICK / 2, r: CORNER_R, pavilion: true },
  { id: 'ft-in', x: IX, z: N - THICK / 2, r: CORNER_R, pavilion: false },
  { id: 'ft-is', x: IX, z: S + THICK / 2, r: CORNER_R, pavilion: false },
  { id: 'ft-gn', x: E - THICK / 2, z: GATE.half + GATE_R, r: GATE_R, pavilion: false },
  { id: 'ft-gs', x: E - THICK / 2, z: -GATE.half - GATE_R, r: GATE_R, pavilion: false },
];

/** A cut through a wall: `from..to` along the wall (world coordinate) and its height. */
export interface Gap {
  readonly from: number;
  readonly to: number;
  readonly top: number;
}

/**
 * Curtain wall runs between the towers, as building-like boxes so the ledge system can use them.
 * `climbable` lists the outward normals of the faces that carry string courses.
 */
export interface WallSpec extends BuildingSpec {
  readonly climbable: readonly { readonly x: number; readonly z: number }[];
  readonly gaps: readonly Gap[];
}

type Normal = { x: number; z: number };
const EAST: Normal = { x: 1, z: 0 };
const WEST: Normal = { x: -1, z: 0 };
const NORTH: Normal = { x: 0, z: 1 };
const SOUTH: Normal = { x: 0, z: -1 };

function wall(
  id: string, x0: number, x1: number, z0: number, z1: number, climbable: Normal[], gaps: Gap[] = [],
): WallSpec {
  return { id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: RAMPART, style: 'sandstone', climbable, gaps };
}

const GATE_TOWER_EDGE = GATE.half + GATE_R * 2;
const CORNER_EDGE = N - THICK / 2 - CORNER_R * 0.8;
const REACH = CORNER_R * 0.8;
const POSTERN_GAP: Gap = { from: POSTERN.x - POSTERN.half, to: POSTERN.x + POSTERN.half, top: POSTERN.top };
const CULVERT_GAP: Gap = { from: CULVERT.x - CULVERT.half, to: CULVERT.x + CULVERT.half, top: CULVERT.top };
export const WALLS: readonly WallSpec[] = [
  wall('fw-en', E - THICK, E, GATE_TOWER_EDGE - 0.6, CORNER_EDGE, [EAST]),
  wall('fw-es', E - THICK, E, -CORNER_EDGE, -GATE_TOWER_EDGE + 0.6, [EAST]),
  wall('fw-n1', W + THICK / 2 + REACH, IX - REACH, N - THICK, N, [NORTH], [POSTERN_GAP]),
  wall('fw-n2', IX + REACH, E - THICK / 2 - REACH, N - THICK, N, [NORTH]),
  wall('fw-s1', W + THICK / 2 + REACH, IX - REACH, S, S + THICK, [SOUTH]),
  wall('fw-s2', IX + REACH, E - THICK / 2 - REACH, S, S + THICK, [SOUTH], [CULVERT_GAP]),
  wall('fw-in', INNER_WALL.x0, INNER_WALL.x1, INNER_GATE.half, CORNER_EDGE, [EAST, WEST]),
  wall('fw-is', INNER_WALL.x0, INNER_WALL.x1, -CORNER_EDGE, -INNER_GATE.half, [EAST, WEST]),
  wall('fw-w', W, W + THICK, -CORNER_EDGE, CORNER_EDGE, [WEST]),
];

/** A wall's solid boxes: its length minus the gaps, with a lintel over each gap. */
export function wallBoxes(w: WallSpec): BoxSpec[] {
  const alongX = w.w > w.d;
  const [a0, a1] = alongX ? [w.x - w.w / 2, w.x + w.w / 2] : [w.z - w.d / 2, w.z + w.d / 2];
  const [c0, c1] = alongX ? [w.z - w.d / 2, w.z + w.d / 2] : [w.x - w.w / 2, w.x + w.w / 2];
  const make = (u0: number, u1: number, y0: number, y1: number): BoxSpec =>
    alongX ? [u0, y0, c0, u1, y1, c1] : [c0, y0, u0, c1, y1, u1];
  const boxes: BoxSpec[] = [];
  let cursor = a0;
  for (const gap of [...w.gaps].sort((p, q) => p.from - q.from)) {
    boxes.push(make(cursor, gap.from, 0, w.h), make(gap.from, gap.to, gap.top, w.h));
    cursor = gap.to;
  }
  boxes.push(make(cursor, a1, 0, w.h));
  return boxes;
}

/** How far a disc's boxes may stand out past its rim, and fall short of it in the notches between them, m. */
const PROUD = 0.08;
const SHORT = 0.05;

/** Nested rectangles with their corners on a circle just outside `r`: together they are its disc, floor and all. */
export function discBoxes({ x, z, r }: { x: number; z: number; r: number }, y0: number, y1: number): BoxSpec[] {
  const out = r + PROUD;
  // The widest step of angle between two corners that leaves the notch between them, at 45 degrees, no deeper than SHORT.
  const step = Math.asin(1 - ((r - SHORT) / out) ** 2);
  const count = Math.ceil(Math.PI / 2 / step);
  return Array.from({ length: count }, (_, i): BoxSpec => {
    const angle = ((i + 0.5) / count) * (Math.PI / 2);
    const [hx, hz] = [out * Math.cos(angle), out * Math.sin(angle)];
    return [x - hx, y0, z - hz, x + hx, y1, z + hz];
  });
}

export const towerBoxes = (t: TowerSpec): BoxSpec[] => discBoxes(t, 0, RAMPART);

/** A gatehouse over a passage: walkable on top, open below. */
export const GATEHOUSE: BoxSpec = [E - THICK, GATE.soffit, -GATE.half, E, RAMPART, GATE.half];
export const INNER_GATEHOUSE: BoxSpec = [INNER_WALL.x0, INNER_GATE.soffit, -INNER_GATE.half, INNER_WALL.x1, RAMPART, INNER_GATE.half];

/** The stone arch frames round the gates: how far they reach along the wall beside the passage, and out from its face. */
export const GATE_ARCH = { border: 1.1, depth: 0.5 } as const;
export const INNER_ARCH = { border: 0.8, depth: 0.4 } as const;

/** The frames' feet, proud of both faces either side of each passage. */
export const GATE_JAMBS: readonly BoxSpec[] = ([
  [GATEHOUSE, GATE.half, GATE_ARCH], [INNER_GATEHOUSE, INNER_GATE.half, INNER_ARCH],
] as const).flatMap(([[x0, soffit, , x1], half, { border, depth }]) => [[x0 - depth, x0], [x1, x1 + depth]].flatMap(
  ([from, to]) => [-1, 1].map((end): BoxSpec => {
    const [z0, z1] = [end * half, end * (half + border)].sort((a, b) => a - b);
    return [from, 0, z0, to, soffit + border, z1];
  })));

/** Masonry lining the main passage, between the gate towers' curves. */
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

/** Shade trees: the maidan before the gate, the open ground behind the road houses, the palace garden and the ward. */
export const TREES: readonly Vec2[] = [
  [-63, -14], [-66, 17], [-61, 31], [-65, -33], [-131, -40], [-131, 40], [-175, -20], [-175, 20],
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
  { points: [[-94, -9], [-94, 9], [-122, 9], [-122, -9]], level: 0 },
];
