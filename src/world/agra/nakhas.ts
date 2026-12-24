// The Nakhas: the livestock market held below the fort each morning (Pelsaert). Open trampled ground between the fort's
// south wall and the mohalla, no two pens alike: rail fences at odd angles, long thatched sheds on posts, troughs, a
// dealer's platform, haystacks and carts, tamarinds for shade. Elephants stand apart by the river side. The goods sold
// beside the animals are in nakhasGoods.ts.
import { cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { createRng, pick, range } from '../rand';
import type { Beast } from './beasts';
import type { CityKit } from './cityKit';
import { NAKHAS_LIFE } from './grounds';
import { addNakhasGoods } from './nakhasGoods';
import { marketShade } from './parts';
import { NAKHAS } from './sites';
import type { TreeSpec } from './trees';
import type { Rect } from './types';
import { ruts, scatter, trodden, type Way } from './wear';
import { bullockCart, fence, fodder, haystack, openShed, trough, type Shed } from './yard';

/** Pens as open polygons: the gap left between first and last point is the way in. */
const PENS: readonly (readonly Vec2[])[] = [
  [[-84, -52], [-72, -50.5], [-69.5, -62], [-81, -65.5], [-86, -56]],
  [[-90, -70], [-77, -72.5], [-79, -84], [-92, -82.5], [-93, -74]],
  [[-101, -53], [-112, -49.5], [-120, -57], [-114, -67], [-103, -65]],
  [[-98, -92], [-86, -95.5], [-89, -106], [-101, -105], [-104, -97]],
];

/** Elephant lines: a stout stake and chain each. Animals are placed on these by beasts.ts. */
const ELEPHANT_STAKES: readonly Vec2[] = [[-117, -78], [-124.5, -86], [-114, -91]];

const SHEDS: readonly Shed[] = [
  [-104.5, -80, -96.5, -68, 2.5], [-72, -91, -64.5, -76, 2.6], [-126, -73, -119, -61.5, 2.5], [-75.5, -112, -62, -104.5, 2.6],
];

export const NAKHAS_TREES: readonly TreeSpec[] = [
  { species: 'pipal', x: -90.2, z: -62.8, h: 11 }, { species: 'neem', x: -108, z: -86, h: 10 }, { species: 'neem', x: -80, z: -100, h: 9 },
  { species: 'neem', x: -121, z: -100, h: 10 }, { species: 'neem', x: -67, z: -69.5, h: 8.5 }, { species: 'neem', x: -124, z: -53.4, h: 9 },
];

/** Off the lanes: through the gaps in the rails to the troughs, along the elephants and in under the shed roofs. */
const INTO_PENS: readonly Way[] = [
  [[-90.5, -51], [-84.4, -54], [-78, -58.4]], [[-95.5, -66], [-91.4, -72], [-86.6, -77.4]], [[-95.5, -62.5], [-102, -61.6], [-109, -58.4]],
  [[-104, -94], [-100.6, -95], [-95, -100.6]], [[-129.4, -80], [-121.4, -82.4]], [[-118.6, -80], [-117.6, -92], [-116, -95]],
  [[-83.5, -90], [-73.4, -84], [-66, -83]], [[-95.4, -74], [-104, -74], [-106, -84]], [[-84, -91], [-84.8, -104], [-87.6, -108.6], [-92.5, -115]],
];
/** From the fort road to where each cart stands. */
const CARTWAYS: readonly Way[] = [
  [[-61, -45], [-75, -46.6], [-88, -46.4], [-93, -55], [-95.4, -64], [-95.2, -83]], [[-61, -47], [-62.4, -56], [-65, -58]],
  [[-88, -46.4], [-128, -46]], [[-61, -97.4], [-78, -92.8], [-90, -89.2], [-97, -89.4], [-107, -95.4], [-116, -95.6]], [[-84.6, -91], [-83.6, -103], [-82, -112], [-76, -114.6]],
];

export function addNakhas(kit: CityKit): void {
  const rng = createRng(1626);
  for (const p of PENS) fence(kit, p);
  for (const s of SHEDS) openShed(kit, s);
  for (const [x, z] of ELEPHANT_STAKES) kit.solid(cs(x, 0, z, 0.32, 1.1, 0.32), 'timber', '#8a6a4c', { tag: 'stake', round: true });
  trough(kit, -77, -57, 'x', 4);
  trough(kit, -110.5, -59, 'z', 3.4);
  trough(kit, -84.5, -78, 'x', 3.6);
  trough(kit, -120.5, -82, 'z', 5);
  haystack(kit, -87.5, -59.5, 1.7, 3.6);
  haystack(kit, -90.4, -58.4, 1.3, 2.8);
  haystack(kit, -126.5, -104, 2, 4.2);
  haystack(kit, -106.5, -108, 1.6, 3.4);
  bullockCart(kit, -97.5, -57, 'z', -1, 'hay', true);
  bullockCart(kit, -66, -58, 'x', -1, 'empty');
  bullockCart(kit, -109, -72.5, 'x', 1, 'sacks', true);
  bullockCart(kit, -84, -112, 'x', 1, 'hay');
  for (const [x, z] of [[-75, -55], [-112, -54], [-85, -76], [-92, -100], [-116, -82], [-122, -88], [-100, -73], [-68, -83], [-122, -67]] as const) fodder(kit, x + range(rng, -1, 1), z + range(rng, -1, 1), rng);
  dealers(kit);
  livestock(kit);
  addNakhasGoods(kit);
  // Hooves have turned the ground in the pens and round the elephants dark; over the rest dust has drifted.
  for (const p of PENS) scatter(kit, 'churned', boundsOf(p), 14, 5, rng);
  scatter(kit, 'churned', [-126, -92, -110, -78], 14, 5, rng);
  scatter(kit, 'worn', NAKHAS, 44, 6, rng);
  trodden(kit, [...NAKHAS_LIFE.paths, ...INTO_PENS], rng);
  ruts(kit, CARTWAYS, rng);
}

const boundsOf = (points: readonly Vec2[]): Rect => {
  const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)];
  return [Math.min(...xs) + 1, Math.min(...zs) + 1, Math.max(...xs) - 1, Math.max(...zs) - 1];
};

/** What is for sale today, in its pen or on its rope. Nose directions vary as beasts' do. */
function livestock(kit: CityKit): void {
  ELEPHANT_STAKES.forEach(([x, z], i) => kit.beast('elephant', x + 2.6, z + (i - 1) * 0.8, [1.3, 1.9, 0.9][i]));
  const pens: readonly (readonly [Beast, number, number, number])[] = [
    ['zebu', -76.5, -60, 0.6], ['zebu', -79.5, -55.6, 2.2], ['zebu', -73.8, -53.4, 4.4], ['zebu', -81.6, -61, 1.1], ['zebu', -74.6, -58.7, 3.4],
    ['horse', -86.5, -75, 1.5], ['horse', -82, -80.4, 2.6], ['horse', -89, -79.6, 0.4],
    ['camel', -107.6, -57.4, 0.3], ['camel', -113.6, -56.5, 1.9], ['camel', -109, -62.6, 3.9],
    ['zebu', -95, -99, 1.2], ['zebu', -91.2, -102.4, 5.2], ['zebu', -97.4, -103, 2.6], ['zebu', -90.4, -98.2, 3.6],
    ['horse', -99, -76.5, 1.57], ['horse', -99.2, -73.4, 1.57], ['horse', -98.8, -70.6, 1.57], ['camel', -122.3, -70.6, 1.2], ['camel', -94.5, -86.4, 4.2],
  ];
  for (const b of pens) kit.beast(...b);
}

/** Where the bargaining is done: hands hidden under a cloth, on a rug, in the shade. */
function dealers(kit: CityKit): void {
  const rng = createRng(41);
  for (const [x, z] of [[-96.5, -49.5], [-104, -88.5]] as const) {
    marketShade(kit, x, z, 4, 3.4, 2.5, rng);
    kit.solid(cs(x, 0, z, 3.4, 0.35, 2.8), 'brick', '#e0c4ac', { tag: 'platform' });
    kit.skin(cs(x, 0.35, z, 2.8, 0.02, 2.2), 'carpet', pick(rng, ['#e0cfc8', '#cfd4dc']));
    kit.skin(cs(x - 0.9, 0.37, z, 0.35, 0.3, 1.2), 'cloth', '#8c2f2a');
  }
}
