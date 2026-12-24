// Climbable ledges, taken from the architecture itself: the chhajja (stone sunshade) over the
// shops, then string courses up to the cornice under the parapet (rows come from ledgeRows.ts,
// generated from the facade height). Only street and lane facades have them; plain alley and outer
// walls can't be climbed. The facade visuals (buildings.ts) and the climber both read this module.
import { agraClimbs } from './agra/registry';
import { buildingFaces } from './faces';
import { FORT_CLIMBS } from './fortClimbs';
import { BUILDINGS } from './layout';
import { ledgeFace, type LedgeFace } from './ledgeFace';

export * from './ledgeFace';
export { BALCONY_HALF_WIDTH, GROUND_STOREY, LINTEL_Y, type LedgeRow } from './ledgeRows';

const HOUSE_FACES = BUILDINGS.flatMap((b) =>
  buildingFaces(b)
    .filter((f) => f.kind === 'street' || f.kind === 'lane')
    .map((f) => ledgeFace(b, { x: f.normal.x, z: f.normal.z }, f.width, f.kind as 'street' | 'lane')),
);

/** The fort's walls and buildings (fortClimbs.ts) are climbable on their marked faces: a drip course, then string courses up. */
const FORT_FACES = FORT_CLIMBS.map((f) => ledgeFace(f.spec, f.normal, f.width, f.kind, f.holds));

/** The new quarters: every open house front, and the great buildings where they are meant to be climbed. */
const AGRA_FACES = agraClimbs().map((f) => ledgeFace(f.spec, f.normal, f.width, f.kind));

export const LEDGE_FACES: readonly LedgeFace[] = [...HOUSE_FACES, ...FORT_FACES, ...AGRA_FACES];

/** The ledge face on building `buildingId` whose outward normal is `normal`, if it is climbable. */
export function ledgeFaceOf(buildingId: string, normal: { x: number; z: number }): LedgeFace | null {
  return LEDGE_FACES.find((f) => f.buildingId === buildingId && f.normal.x === normal.x && f.normal.z === normal.z) ?? null;
}
