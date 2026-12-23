// The quarters of the city as data: names, houses, walking paths, gathering places and guard rounds.
// Geometry is built from the same entries (registry.ts). Positions of single great buildings: sites.ts.
import { GHAT_LIFE, MANSION_LIFE, MARBLE_HOUSES, MARBLE_LIFE, NAKHAS_LIFE, SQUARE_LIFE } from './grounds';
import { haveliHouses } from './haveli';
import { MOHALLA_GATHERINGS, MOHALLA_HAVELIS, MOHALLA_HOUSES, MOHALLA_PATHS } from './mohalla';
import { NORTHSIDE_GATHERINGS, NORTHSIDE_HOUSES, NORTHSIDE_PATHS } from './northside';
import { FIELDS, GARDEN, GHAT, KATRA, MANSION, MARBLE_YARD, MOSQUE, NAKHAS, SARAI, SQUARE, STRAND } from './sites';
import { STRAND_LIFE } from './strand';
import type { District, House } from './types';
import { FIELD_PATHS, GARDEN_GATHERINGS, GARDEN_HOUSES, GARDEN_PATHS, KATRA_GATHERINGS, KATRA_HOUSES, KATRA_PATHS, KATRA_ROUNDS, SARAI_GATHERINGS, SARAI_HOUSES, SARAI_PATHS, SARAI_ROUNDS, TOLL_ROUNDS } from './westside';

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
  { ...NONE, ...SQUARE_LIFE, id: 'square', name: 'Tripolia Square', area: SQUARE },
  { ...NONE, ...MANSION_LIFE, id: 'mansion', name: "The Prince's Mansion", area: MANSION },
  { ...NONE, ...GHAT_LIFE, id: 'ghat', name: 'The bathing steps', area: GHAT },
  { ...NONE, ...STRAND_LIFE, id: 'strand', name: 'The strand', area: STRAND },
  { ...NONE, ...NAKHAS_LIFE, id: 'nakhas', name: 'The Nakhas', area: NAKHAS },
  { ...NONE, ...MARBLE_LIFE, id: 'marble', name: 'The marble yard', area: MARBLE_YARD, houses: MARBLE_HOUSES },
  { ...NONE, id: 'sarai', name: 'The sarai', area: SARAI, houses: SARAI_HOUSES, paths: SARAI_PATHS, gatherings: SARAI_GATHERINGS, rounds: SARAI_ROUNDS },
  { ...NONE, id: 'katra', name: 'The cloth market', area: KATRA, houses: KATRA_HOUSES, paths: KATRA_PATHS, gatherings: KATRA_GATHERINGS, rounds: KATRA_ROUNDS },
  { ...NONE, id: 'garden', name: 'The walled garden', area: GARDEN, houses: GARDEN_HOUSES, paths: GARDEN_PATHS, gatherings: GARDEN_GATHERINGS },
  { ...NONE, id: 'fields', name: 'The fields', area: FIELDS, paths: FIELD_PATHS, gatherings: [{ at: [58, -64.7], count: 4, radius: 0.85 }], rounds: TOLL_ROUNDS },
];

/** Every new house, courtyard houses broken into their wings. */
export const AGRA_HOUSES: readonly House[] = DISTRICTS.flatMap((d) => [...d.houses, ...d.havelis.flatMap(haveliHouses)]);
