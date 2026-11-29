// Climbable ledges, taken from the architecture itself: the chhajja (stone sunshade) over the
// shops, a sill band under the upper windows, a lintel band above them, and the cornice under
// the parapet. Only street and lane facades have them; plain alley and outer walls can't be
// climbed. The facade visuals (buildings.ts) and the climber both read this module.
import { buildingFaces } from './faces';
import { BUILDINGS, type BuildingSpec } from './layout';

/** Height of the ground storey; the chhajja and upper floor start here. */
export const GROUND_STOREY = 3.3;
export const BAY_WIDTH = 2.6;
export const SILL_Y = GROUND_STOREY + 0.7;
export const LINTEL_Y = GROUND_STOREY + 2.1;
/** Chhajja depth on climbable faces (kept shallow so a climber passes close to it). */
export const CHHAJJA_DEPTH = { street: 0.45, lane: 0.4 } as const;
/** Ledges stop this far short of the building corners. */
const CORNER_MARGIN = 0.35;
/** The jharokha balcony spans this far either side of its bay centre (and its gap in the bands). */
export const BALCONY_HALF_WIDTH = 1.05;
const BALCONY_SPAN = { bottom: GROUND_STOREY + 0.05, top: GROUND_STOREY + 2.4 };

export interface LedgeRow {
  /** Height of the grip (the top edge of the ledge). */
  readonly y: number;
  /** How far the grip sits out from the wall plane. */
  readonly out: number;
  /** Runs of the row along the wall (u, metres from the wall centre); gaps at balconies. */
  readonly spans: ReadonlyArray<readonly [from: number, to: number]>;
}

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
  b: BuildingSpec, normal: { x: number; z: number }, width: number, kind: 'street' | 'lane',
): LedgeFace {
  const origin = { x: b.x + (normal.x * b.w) / 2, z: b.z + (normal.z * b.d) / 2 };
  const centres = bayCentres(width);
  const balconyU = kind === 'street' ? centres[balconyBay(b.id, normal.x, normal.z, centres.length)] : null;
  const full: [number, number] = [-width / 2 + CORNER_MARGIN, width / 2 - CORNER_MARGIN];
  const cornice = b.h - 0.12;
  const rows: LedgeRow[] = [{ y: GROUND_STOREY, out: CHHAJJA_DEPTH[kind], spans: [full] }];
  for (const y of [SILL_Y, LINTEL_Y]) {
    if (y < cornice - 0.3) rows.push({ y, out: 0.1, spans: spansAround(full, y, balconyU) });
  }
  rows.push({ y: cornice, out: 0.1, spans: [full] });
  return {
    buildingId: b.id, origin, normal, along: { x: normal.z, z: -normal.x }, width, kind, top: b.h, rows, balconyU,
  };
}

function spansAround(full: [number, number], y: number, balconyU: number | null): Array<[number, number]> {
  if (balconyU === null || y < BALCONY_SPAN.bottom || y > BALCONY_SPAN.top) return [full];
  const gapFrom = balconyU - BALCONY_HALF_WIDTH;
  const gapTo = balconyU + BALCONY_HALF_WIDTH;
  return [[full[0], gapFrom], [gapTo, full[1]]].filter(([a, c]) => c - a > 0.5) as Array<[number, number]>;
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

export const LEDGE_FACES: readonly LedgeFace[] = BUILDINGS.flatMap((b) =>
  buildingFaces(b)
    .filter((f) => f.kind === 'street' || f.kind === 'lane')
    .map((f) => ledgeFace(b, { x: f.normal.x, z: f.normal.z }, f.width, f.kind as 'street' | 'lane')),
);

/** The ledge face on building `buildingId` whose outward normal is `normal`, if it is climbable. */
export function ledgeFaceOf(buildingId: string, normal: { x: number; z: number }): LedgeFace | null {
  return LEDGE_FACES.find((f) => f.buildingId === buildingId && f.normal.x === normal.x && f.normal.z === normal.z) ?? null;
}
