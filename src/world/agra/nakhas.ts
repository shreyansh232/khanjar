// The Nakhas: the livestock market held below the fort each morning (Pelsaert). Open trampled ground between the fort's
// south wall and the mohalla, no two pens alike: rail fences at odd angles, long thatched sheds on posts, troughs, a
// dealer's platform, haystacks and carts, tamarinds for shade. Elephants stand apart by the river side.
import { cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { createRng, pick, range } from '../rand';
import type { CityKit } from './cityKit';
import { marketShade } from './parts';
import type { TreeSpec } from './trees';
import { bullockCart, fence, fodder, haystack, openShed, trough, type Shed } from './yard';

/** Pens as open polygons: the gap left between first and last point is the way in. */
export const PENS: readonly (readonly Vec2[])[] = [
  [[-84, -52], [-72, -50.5], [-69.5, -62], [-81, -65.5], [-86, -56]],
  [[-90, -70], [-77, -72.5], [-79, -84], [-92, -82.5], [-93, -74]],
  [[-101, -53], [-112, -49.5], [-120, -57], [-114, -67], [-103, -65]],
  [[-98, -92], [-86, -95.5], [-89, -106], [-101, -105], [-104, -97]],
];

/** Elephant lines: a stout stake and chain each. Animals are placed on these by beasts.ts. */
export const ELEPHANT_STAKES: readonly Vec2[] = [[-117, -78], [-124.5, -86], [-114, -91]];

const SHEDS: readonly Shed[] = [
  [-104.5, -80, -96.5, -68, 2.5], [-72, -91, -64.5, -76, 2.6], [-126, -73, -119, -61.5, 2.5], [-75.5, -112, -62, -104.5, 2.6],
];

export const NAKHAS_TREES: readonly TreeSpec[] = [
  { species: 'pipal', x: -94, z: -61, h: 11 }, { species: 'neem', x: -108, z: -86, h: 10 }, { species: 'neem', x: -80, z: -100, h: 9 },
  { species: 'neem', x: -121, z: -100, h: 10 }, { species: 'neem', x: -67, z: -69.5, h: 8.5 }, { species: 'neem', x: -128, z: -52, h: 9 },
];

export const NAKHAS_PATHS: readonly (readonly Vec2[])[] = [
  [[-61.5, -46], [-88, -47], [-95.5, -64], [-94.6, -88], [-83.5, -90], [-61, -98]],
  [[-88, -47], [-128, -46.5], [-130, -78], [-107.5, -95], [-94.6, -88]],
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
  haystack(kit, -124, -104, 2, 4.2);
  haystack(kit, -106.5, -108, 1.6, 3.4);
  bullockCart(kit, -97.5, -57, 'z', -1, 'hay');
  bullockCart(kit, -66, -58, 'x', -1, 'empty');
  bullockCart(kit, -109, -72.5, 'x', 1, 'sacks');
  bullockCart(kit, -84, -112, 'x', 1, 'hay');
  for (const [x, z] of [[-75, -55], [-112, -54], [-85, -76], [-92, -100], [-116, -82], [-122, -88], [-100, -73], [-68, -83], [-122, -67]] as const) fodder(kit, x + range(rng, -1, 1), z + range(rng, -1, 1), rng);
  dealers(kit);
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
