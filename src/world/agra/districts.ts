// The quarters of the city as data: names, houses, walking paths, gathering places and guard rounds.
// Geometry is built from the same entries (registry.ts). Positions of single great buildings: sites.ts.
import { haveliHouses } from './haveli';
import { MOHALLA_GATHERINGS, MOHALLA_HAVELIS, MOHALLA_HOUSES, MOHALLA_PATHS } from './mohalla';
import { NORTHSIDE_GATHERINGS, NORTHSIDE_HOUSES, NORTHSIDE_PATHS } from './northside';
import { FIELDS, GARDEN, GHAT, KATRA, MANSION, MARBLE_YARD, MOSQUE, NAKHAS, SARAI, SQUARE } from './sites';
import type { District, House } from './types';

const NONE = { houses: [], havelis: [], paths: [], gatherings: [], rounds: [] } as const;

export const DISTRICTS: readonly District[] = [
  {
    ...NONE, id: 'mohalla', name: 'The mohalla', area: [-58, -120, 35, -44],
    houses: MOHALLA_HOUSES, havelis: MOHALLA_HAVELIS, paths: MOHALLA_PATHS, gatherings: MOHALLA_GATHERINGS,
  },
  {
    ...NONE, id: 'northside', name: 'Behind the mosque', area: [-116, 44, 30, 136],
    houses: NORTHSIDE_HOUSES, paths: NORTHSIDE_PATHS, gatherings: NORTHSIDE_GATHERINGS,
  },
  { ...NONE, id: 'mosque', name: 'The Congregational Mosque', area: MOSQUE },
  { ...NONE, id: 'square', name: 'Tripolia Square', area: SQUARE },
  { ...NONE, id: 'mansion', name: "The Prince's Mansion", area: MANSION },
  { ...NONE, id: 'ghat', name: 'The bathing steps', area: GHAT },
  { ...NONE, id: 'nakhas', name: 'The Nakhas', area: NAKHAS },
  { ...NONE, id: 'marble', name: 'The marble yard', area: MARBLE_YARD },
  { ...NONE, id: 'sarai', name: 'The sarai', area: SARAI },
  { ...NONE, id: 'katra', name: 'The cloth market', area: KATRA },
  { ...NONE, id: 'garden', name: 'The walled garden', area: GARDEN },
  { ...NONE, id: 'fields', name: 'The fields', area: FIELDS },
];

/** Every new house, courtyard houses broken into their wings. */
export const AGRA_HOUSES: readonly House[] = DISTRICTS.flatMap((d) => [...d.houses, ...d.havelis.flatMap(haveliHouses)]);
