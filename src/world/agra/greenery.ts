// Every tree inside the city: the ones its quarters place by name, and shade trees in yards, courts and lane corners
// wherever there is room for one. From a height Agra was "a royal park rather than a city" (Pelsaert), its houses "like
// old castles buried in forests" (Bernier). All of them have trunks that stop a runner.
import { cs } from '../fortKit';
import { createRng, hashSeed, range, type Rng } from '../rand';
import type { CityKit } from './cityKit';
import { FIELD_TREES } from './fields';
import { gardenTrees } from './garden';
import { GHAT_PIPAL } from './ghat';
import { KATRA_TREES } from './katra';
import { fromWays, LANE_PIPAL, vacant } from './lanes';
import { mansionPlants } from './mansion';
import { MARBLE_TREES } from './marbleYard';
import { CLERK_COURT } from './mohalla';
import { NAKHAS_TREES } from './nakhas';
import { SARAI_TREES } from './sarai';
import { SQUARE_TREES } from './square';
import type { Species, TreeSpec } from './trees';
import type { Rect } from './types';

/** Where yard trees may stand: the quarters where people live, clear of the old bazaar and of the great works' own ground. */
const LIVED_IN: readonly Rect[] = [[-58, -121, 35, -45.5], [-157, 119, 31, 139], [13, 45, 31, 119], [-57, 56, 12, 61], [31, -36, 101, 134]];
/** Markets and working yards, where shade is wanted but the ground is needed. */
const WORKED: readonly Rect[] = [[-128, -124, -62, -46], [-168, -122, -129, -46]];
/** A tree wants this much free ground each way, and a wall or a neighbour's shed no farther off than this. */
const ROOM = 1.3;
const SHELTER = 3.1;
const APART = { lived: 13, worked: 17 } as const;
/** Crowns reach about this far: nearer to a way than this they would roof it over and leave the lane in the dark. */
const CROWN = 4.8;
/** A great gate is seen whole from this far off. */
const IN_VIEW = 15;
/** Plants lower than this are flowers and hedges: anyone can walk through them. */
const TREE = 4;

export function addGreenery(kit: CityKit): void {
  const named = [
    ...SQUARE_TREES, ...mansionPlants(), ...NAKHAS_TREES, ...MARBLE_TREES, ...SARAI_TREES, ...KATRA_TREES, ...gardenTrees(), ...FIELD_TREES, LANE_PIPAL, GHAT_PIPAL,
  ];
  // What happens in the clerk’s courtyard must be seen from its roofs.
  const yards = yardTrees(kit, LIVED_IN, APART.lived, named).filter((t) => !within(CLERK_COURT, t));
  const planted = [...named, ...yards, ...yardTrees(kit, WORKED, APART.worked, named)];
  kit.plants.push(...planted);
  for (const t of planted) if (t.h > TREE) trunk(kit, t);
}

function within([x0, z0, x1, z1]: Rect, { x, z }: TreeSpec): boolean {
  return x > x0 && x < x1 && z > z0 && z < z1;
}

function trunk(kit: CityKit, { species, x, z, h }: TreeSpec): void {
  const thick = species === 'palm' || species === 'cypress' ? 0.36 : Math.min(0.75, h * 0.062);
  kit.collide(cs(x, 0, z, thick, h * 0.4, thick), 'tree');
}

/** Tries places on a loose grid; keeps those with room to stand and something to stand beside. */
function yardTrees(kit: CityKit, grounds: readonly Rect[], apart: number, others: readonly TreeSpec[]): TreeSpec[] {
  const found: TreeSpec[] = [];
  const far = (x: number, z: number): boolean => [...others, ...found].every((t) => t.h < TREE || Math.hypot(t.x - x, t.z - z) > apart)
    && fromWays([x, z]) > CROWN && kit.gates.every(([gx, gz]) => Math.hypot(gx - x, gz - z) > IN_VIEW);
  const around = (x: number, z: number, r: number): Rect => [x - r, z - r, x + r, z + r];
  for (const [x0, z0, x1, z1] of grounds) for (let gx = x0 + 1.5; gx < x1; gx += 2.4) for (let gz = z0 + 1.5; gz < z1; gz += 2.4) {
    // Each place has chances of its own, so that goods set down in one yard do not change the trees of another.
    const rng = createRng(hashSeed(`tree:${gx.toFixed(1)}:${gz.toFixed(1)}`));
    const [x, z] = [gx + range(rng, -0.8, 0.8), gz + range(rng, -0.8, 0.8)];
    if (far(x, z) && vacant(kit, around(x, z, ROOM)) && !vacant(kit, around(x, z, SHELTER))) found.push({ species: kind(rng), x, z, h: range(rng, 7, 10.5) });
  }
  return found;
}

function kind(rng: Rng): Species {
  const lot = rng();
  return lot < 0.6 ? 'neem' : lot < 0.76 ? 'mango' : lot < 0.88 ? 'palm' : 'pipal';
}
