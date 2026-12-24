// Climbable ledges, taken from the architecture itself: the chhajja (stone sunshade) over the
// shops, then string courses up to the cornice under the parapet (rows come from ledgeRows.ts,
// generated from the facade height). Only street and lane facades have them; plain alley and outer
// walls can't be climbed. The facade visuals (buildings.ts) and the climber both read this module.
import { buildingFaces } from './faces';
import { FORT_CLIMBS } from './fortClimbs';
import { BUILDINGS, type BuildingSpec } from './layout';
import { GROUND_STOREY, buildRows, type LedgeRow, type Span } from './ledgeRows';

export { BALCONY_HALF_WIDTH, GROUND_STOREY, LINTEL_Y, type LedgeRow } from './ledgeRows';

export const BAY_WIDTH = 2.6;
/** Window sills sit this far above the chhajja; the lintel course just above the windows is the first row. */
export const SILL_Y = GROUND_STOREY + 0.5;
/** Chhajja depth on climbable faces (kept shallow so a climber passes close to it). */
export const CHHAJJA_DEPTH = { street: 0.45, lane: 0.4 } as const;
/** Ledges stop this far short of the building corners. */
const CORNER_MARGIN = 0.1;

export interface LedgeFace {
  readonly buildingId: string;
  /** Wall centre at ground level, outward normal, and the along-wall axis (right when facing it). */
  readonly origin: { readonly x: number; readonly z: number };
  readonly normal: { readonly x: number; readonly z: number };
  readonly along: { readonly x: number; readonly z: number };
  readonly width: number;
  readonly kind: 'street' | 'lane';
  /** Roof height: the parapet is the last hold, mantled over onto the roof. */
  readonly top: number;
  readonly rows: readonly LedgeRow[];
  /** Bay centre of the jharokha, if this face has one. */
  readonly balconyU: number | null;
}

/** Bay centres along a wall of `width` (shared with the facade so windows and ledges agree). */
export function bayCentres(width: number): number[] {
  const bays = Math.max(1, Math.floor((width - 0.6) / BAY_WIDTH));
  const bay = width / bays;
  return Array.from({ length: bays }, (_, i) => -width / 2 + bay * (i + 0.5));
}

/** Which bay carries the street face's balcony — a stable choice per wall. */
export function balconyBay(buildingId: string, nx: number, nz: number, bays: number): number {
  const code = [...buildingId].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) + nx * 3 + nz * 5;
  return Math.abs(code) % bays;
}

/** Faces of `b` that face a street or lane, with their ledges. `kind` comes from the facade classifier. */
export function ledgeFace(
  b: BuildingSpec, normal: { x: number; z: number }, width: number, kind: 'street' | 'lane', holds?: (out: number) => Span,
): LedgeFace {
  const origin = { x: b.x + (normal.x * b.w) / 2, z: b.z + (normal.z * b.d) / 2 };
  const centres = bayCentres(width);
  const balconyU = kind === 'street' ? centres[balconyBay(b.id, normal.x, normal.z, centres.length)] : null;
  const full: [number, number] = [-width / 2 + CORNER_MARGIN, width / 2 - CORNER_MARGIN];
  const along = { x: normal.z, z: -normal.x };
  const ends = b.bare?.map((at) => (normal.x === 0 ? (at - origin.x) * along.x : (at - origin.z) * along.z));
  const bare: Span | undefined = ends && [Math.min(...ends), Math.max(...ends)];
  const rows = buildRows({ top: b.h, shelfDepth: CHHAJJA_DEPTH[kind], full, balconyU, bare, holds });
  return {
    buildingId: b.id, origin, normal, along, width, kind, top: b.h, rows, balconyU,
  };
}

/** Index of the span of `row` containing `u`, or -1. */
export function spanAt(row: LedgeRow, u: number): number {
  return row.spans.findIndex(([a, c]) => u >= a - 1e-6 && u <= c + 1e-6);
}

/** World point of a grip at (u along the wall, y) on `face`, `out` metres off the wall. */
export function facePoint(face: LedgeFace, u: number, y: number, out: number): { x: number; y: number; z: number } {
  return {
    x: face.origin.x + face.along.x * u + face.normal.x * out,
    y,
    z: face.origin.z + face.along.z * u + face.normal.z * out,
  };
}

/** Position along `face` of a world point. */
export function uOf(face: LedgeFace, p: { x: number; z: number }): number {
  return (p.x - face.origin.x) * face.along.x + (p.z - face.origin.z) * face.along.z;
}

const HOUSE_FACES = BUILDINGS.flatMap((b) =>
  buildingFaces(b)
    .filter((f) => f.kind === 'street' || f.kind === 'lane')
    .map((f) => ledgeFace(b, { x: f.normal.x, z: f.normal.z }, f.width, f.kind as 'street' | 'lane')),
);

/** The fort's walls and buildings (fortClimbs.ts) are climbable on their marked faces: a drip course, then string courses up. */
const FORT_FACES = FORT_CLIMBS.map((f) => ledgeFace(f.spec, f.normal, f.width, f.kind, f.holds));

export const LEDGE_FACES: readonly LedgeFace[] = [...HOUSE_FACES, ...FORT_FACES];

/** The ledge face on building `buildingId` whose outward normal is `normal`, if it is climbable. */
export function ledgeFaceOf(buildingId: string, normal: { x: number; z: number }): LedgeFace | null {
  return LEDGE_FACES.find((f) => f.buildingId === buildingId && f.normal.x === normal.x && f.normal.z === normal.z) ?? null;
}
