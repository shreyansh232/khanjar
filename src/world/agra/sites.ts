// Where the great works of the city stand: the one place their positions are written. Builders, the river, the edges
// and the plan in docs/ all read it. Compass: see types.ts. Sources for each choice: docs/AGRA_1656.md.
import type { Vec2 } from '../layout';
import type { Rect } from './types';

/** The walkable city, from the deep water in the east to the fields in the west. */
export const CITY: Rect = [-196, -126, 100, 136];

/** Congregational mosque (1648): court on a high platform, prayer hall at its west end, great gate facing the fort. */
export const MOSQUE: Rect = [-52, 62, 12, 118];
export const MOSQUE_AXIS = 90;
export const MOSQUE_FLOOR = 3.3;

/** The square between the mosque and the fort, with its three-arched gate on the south side. */
export const SQUARE: Rect = [-116, 46, -58, 118];
export const TRIPOLIA: Rect = [-88, 42, -60, 47];

/** The prince's mansion on the river, upstream of the fort: walled garden, river terrace, gate toward the square. */
export const MANSION: Rect = [-178, 46, -120, 104];
export const RIVER_TERRACE = 3.6;
export const MANSION_AXIS = 75;

/** Bathing steps north of the mansion, on the raised bank at the end of the ghat street. */
export const GHAT: Rect = [-186, 110, -160, 134];

/** Merchants' walled inn west of the bazaar: cells round a court, a cupola over each, one great gate. */
export const SARAI: Rect = [30, -32, 98, 35];
/** Cloth market: a walled court of shops with a gate at each end. */
export const KATRA: Rect = [33, 48, 94, 88];
/** A nobleman's walled garden, north of the cloth market. */
export const GARDEN: Rect = [31, 91, 97, 133];

/** Sand between the fort's river wall and the water. */
export const STRAND: Rect = [-187, -44, -169, 34];

/** Livestock market below the fort (Pelsaert's Nakhas) and the marble yard at the stone landing. */
export const NAKHAS: Rect = [-128, -124, -62, -46];
export const MARBLE_YARD: Rect = [-180, -108, -134, -48];

/** Fields, a village and a bullock well where the city stops. */
export const FIELDS: Rect = [36, -124, 99, -45];

/** The old gate over the north end of the bazaar street: Akbar's gates "now stand in the middle of the city". */
export const OLD_GATE = { x: 0, z: 54, half: 2.5, soffit: 7.5 } as const;

/** The tomb across the bend: seen, never reached. Scale is of the real monument, to look right at this distance. */
export const TAJ = { x: -318, z: -200, scale: 0.42 } as const;

/** Waterlines, north to south, from haze to haze. The river runs south past the fort, then turns east past the tomb. */
export const NEAR_BANK: readonly Vec2[] = [
  [-216, 720], [-187, 260], [-187, -60], [-190, -84], [-198, -106], [-212, -126], [-232, -145], [-255, -158], [-290, -166], [-520, -170], [-900, -214],
];
export const FAR_BANK: readonly Vec2[] = [
  [-318, 720], [-264, 260], [-262, -10], [-266, -40], [-278, -64], [-300, -82], [-335, -92], [-520, -100], [-900, -128],
];
