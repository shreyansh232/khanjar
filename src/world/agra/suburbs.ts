// The rest of Agra, beyond where anyone can walk: "more than three times as large" as the part inside the old gates
// (Pelsaert), thinning into gardens and fields, and up the river one lord's palace after another. Scenery: no colliders.
// Every house here is a dozen boxes; what makes it a city is that there are many and no two rows line up.
import { BoxGeometry, Color } from 'three';
import { Batcher, place } from '../batch';
import type { Vec2 } from '../layout';
import { createRng, pick, range, type Rng } from '../rand';
import { chhatri } from '../roofs';
import { againstWall, UNIT_GROUND, archPanel, pishtaq } from '../shapes';
import { STONE, tint } from './cityKit';
import { OCTAGON } from './forms';
import { bankX } from './river';
import { TRACKS } from './roads';
import { NEAR_BANK } from './sites';
import type { TreeSpec } from './trees';
import type { Rect } from './types';

interface Suburb {
  readonly area: Rect;
  /** Where the crowding is greatest, and how far from it the last house stands. */
  readonly heart: Vec2;
  readonly reach: number;
}

const SUBURBS: readonly Suburb[] = [
  { area: [-168, 151, 112, 262], heart: [-48, 130], reach: 150 },
  { area: [-62, -222, 74, -134], heart: [2, -118], reach: 100 },
  { area: [114, -30, 196, 118], heart: [98, 40], reach: 92 },
];
/** The lords' river fronts, from just above the bathing steps to the haze: [south end, north end, wall height]. */
export const ESTATES: readonly (readonly [z0: number, z1: number, h: number])[] = [[150, 196, 4.4], [204, 262, 5.2], [270, 318, 4], [330, 392, 5.6], [404, 452, 4.4], [466, 530, 5]];
/** From the water back to the garden's rear wall. */
export const DEPTH = 46;

export const inEstate = (x: number, z: number, margin: number): boolean =>
  ESTATES.some(([z0, z1]) => z > z0 - margin && z < z1 + margin && x < bankX(NEAR_BANK, z) + DEPTH + 8 + margin);

/** Middle of a house plot to the next, before each is pushed about. */
const PLOT = 10.6;
const LANE = 3.4;
const ROADS = TRACKS.flatMap(({ points }) => points.slice(1).map((b, i) => [points[i], b] as const));

/** The roads out keep their width between the houses (countryside.ts draws them). */
const onRoad = (x: number, z: number): boolean => ROADS.some(([[ax, az], [bx, bz]]) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < 9.5;
});

export interface OuterHouse {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

/** Same houses every time: the ground, the fields and the trees all have to make room for them. */
export const OUTER_HOUSES: readonly OuterHouse[] = SUBURBS.flatMap(({ area: [x0, z0, x1, z1], heart, reach }, s) => {
  const rng = createRng(1700 + s);
  const houses: OuterHouse[] = [];
  for (let j = 0, z = z0; z < z1; j++, z += PLOT + (j % 3 === 1 ? LANE : 0)) {
    // Each row starts somewhere else and wanders, so no lane runs straight across.
    for (let i = 0, x = x0 + rng() * PLOT; x < x1; i++, x += PLOT * range(rng, 0.86, 1.05) + (i % 4 === 2 ? LANE : 0)) {
      const px = x + range(rng, -1, 1);
      const pz = z + Math.sin(x * 0.045 + s) * 6 + range(rng, -1.4, 1.4);
      const far = Math.hypot(px - heart[0], (pz - heart[1]) * 1.15) / reach;
      if (rng() < far ** 2.6 * 1.2 || onRoad(px, pz) || inEstate(px, pz, 6)) continue;
      houses.push({ x: px, z: pz, w: range(rng, 6.6, PLOT + 0.4), d: range(rng, 6.4, PLOT + 0.2), h: range(rng, 3, 7.4) * (1 - far * 0.25) });
    }
  }
  return houses;
});

/** How much `x, z` is town rather than country: 1 among houses, 0 well away from them. */
export function builtUp(x: number, z: number): number {
  let near = Infinity;
  for (const h of OUTER_HOUSES) near = Math.min(near, Math.max(Math.abs(x - h.x) - h.w / 2, Math.abs(z - h.z) - h.d / 2));
  return Math.min(1, Math.max(0, 1 - (near - 3) / 7));
}

const PLAIN = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const BAY = archPanel(2, 1.8);
const FRAME = againstWall(pishtaq(2, 1.8, 0.45, 0.15));
const DIM = new Color('#ffffff');
const RED = new Color(STONE.red);
const BUFF = new Color(STONE.buff);
const LIME = ['#ead9b6', '#e3cba0', '#d9bd92', '#efe2c6', '#e2b394', '#d8c4a0'];

/** Embankment with arcades and corner towers, a pavilion over it, garden walls behind. Faces the river (-X). */
function estate(b: Batcher, [z0, z1, h]: readonly [number, number, number], rng: Rng): void {
  const mid = (z0 + z1) / 2;
  const x = bankX(NEAR_BANK, mid) + 9;
  const long = z1 - z0;
  b.add('sandstone', PLAIN, place(x + 8, -0.5, mid, 0, 16, h + 0.5, long), { color: RED, grime: 0.8 });
  b.add('sandstone', PLAIN, place(x + 8, h, mid, 0, 16.6, 0.35, long + 0.6), { color: BUFF });
  for (let z = z0 + 5; z < z1 - 4; z += 3.7) {
    b.add('dark', BAY, place(x - 0.03, 0.7, z, -Math.PI / 2), { color: DIM });
    b.add('sandstone', FRAME, place(x, 0.7, z, -Math.PI / 2), { color: BUFF });
  }
  for (const z of [z0, z1]) for (const [tx, r] of [[x, 5.6], [x + DEPTH, 4]] as const) {
    b.add('sandstone', OCTAGON, place(tx, -0.5, z, 0, r, h + 3.6, r), { color: RED });
    b.add('sandstone', OCTAGON, place(tx, h + 2.9, z, 0, r + 0.9, 0.35, r + 0.9), { color: BUFF });
    chhatri(b, place(tx, h + 3.2, z, 0, r * 0.42, r * 0.4, r * 0.42), true);
  }
  // Garden walls, and the river pavilion: white or red as the lord's rank allowed.
  for (const [cx, cz, sx, sz] of [[x + 30, z0, 32, 0.9], [x + 30, z1, 32, 0.9], [x + DEPTH, mid, 0.9, long]] as const) b.add('plaster', PLAIN, place(cx, 0, cz, 0, sx, 4.6, sz), { color: tint('#d9b98c', range(rng, 0.92, 1.04)) });
  const white = rng() < 0.55;
  const [wide, tall] = [long * range(rng, 0.34, 0.48), range(rng, 4.4, 6.4)];
  const px = x + 8.5;
  b.add(white ? 'marble' : 'sandstone', PLAIN, place(px, h + 0.35, mid, 0, 7.4, tall, wide), { color: white ? new Color(STONE.cream) : RED });
  b.add('sandstone', PLAIN, place(px, h + tall + 0.35, mid, 0, 9.2, 0.25, wide + 1.8), { color: BUFF });
  for (let z = mid - wide / 2 + 2; z < mid + wide / 2 - 1; z += 3) for (const s of [-1, 1]) {
    b.add('dark', BAY, place(px + s * 3.73, h + 0.4, z, (s * Math.PI) / 2, 1, tall / 4.4, 1), { color: DIM });
    b.add('sandstone', FRAME, place(px + s * 3.7, h + 0.4, z, (s * Math.PI) / 2, 1, tall / 4.4, 1), { color: BUFF });
  }
  for (const s of [-1, 1]) chhatri(b, place(px, h + tall + 0.6, mid + s * (wide / 2 - 1.6), 0, 1.7, 1.6, 1.7), white);
}

/** Cypress and fruit trees in every estate, neem and pipal in the yards of the town. */
export function suburbTrees(): TreeSpec[] {
  const rng = createRng(1710);
  const gardens = ESTATES.flatMap(([z0, z1]) => Array.from({ length: 15 }, (_, i): TreeSpec => {
    const z = range(rng, z0 + 4, z1 - 4);
    const cypress = i % 3 === 0;
    return { species: cypress ? 'cypress' : 'mango', x: bankX(NEAR_BANK, z) + 9 + range(rng, 20, DEPTH - 4), z, h: cypress ? range(rng, 8, 11) : range(rng, 5.5, 9) };
  }));
  const yards = OUTER_HOUSES.flatMap((h): TreeSpec[] => (rng() < 0.3 ? [{ species: rng() < 0.15 ? 'palm' : 'neem', x: h.x + h.w / 2 + 1.6, z: h.z + h.d / 2 + 1.2, h: range(rng, 6.5, 10) }] : []));
  return [...gardens, ...yards];
}

export function drawSuburbs(batch: Batcher): void {
  const rng = createRng(1720);
  for (const e of ESTATES) estate(batch, e, rng);
  for (const h of OUTER_HOUSES) outerHouse(batch, h, rng);
}

/** Walls, a parapet round a sunk terrace, holes for windows, and on some a second floor or a court. */
function outerHouse(b: Batcher, { x, z, w, d, h }: OuterHouse, rng: Rng): void {
  const wall = tint(pick(rng, LIME), range(rng, 0.86, 1.02));
  const roof = tint('#cfae86', range(rng, 0.84, 1));
  b.add('plaster', PLAIN, place(x, 0, z, 0, w, h, d), { color: wall, grime: 1 });
  b.add('plaster', UNIT_GROUND, place(x, h + 0.02, z, 0, w - 0.5, 1, d - 0.5), { color: roof });
  for (const [u, v, sx, sz] of [[0, d / 2, w, 0.3], [0, -d / 2, w, 0.3], [w / 2, 0, 0.3, d], [-w / 2, 0, 0.3, d]] as const) b.add('plaster', PLAIN, place(x + u, h, z + v, 0, sx, 0.55, sz), { color: wall });
  if (w > 9.5 && d > 9 && rng() < 0.45) b.add('dark', UNIT_GROUND, place(x + range(rng, -1, 1), h + 0.05, z, 0, w * 0.34, 1, d * 0.34), { color: DIM });
  else if (rng() < 0.5) {
    const [sw, sd] = [w * range(rng, 0.35, 0.6), d * range(rng, 0.35, 0.6)];
    const [ux, uz] = [(rng() < 0.5 ? -1 : 1) * (w - sw) * 0.42, (rng() < 0.5 ? -1 : 1) * (d - sd) * 0.42];
    b.add('plaster', PLAIN, place(x + ux, h, z + uz, 0, sw, range(rng, 2.2, 2.8), sd), { color: tint('#e3cba0', range(rng, 0.9, 1.05)) });
  }
  for (const s of [-1, 1]) {
    for (let u = -w / 2 + 1.5; u < w / 2 - 0.8; u += 2.7) if (rng() < 0.7) b.add('dark', PLAIN, place(x + u, h * 0.52, z + (s * d) / 2, 0, 0.7, 0.95, 0.06), { color: DIM });
    for (let u = -d / 2 + 1.5; u < d / 2 - 0.8; u += 2.7) if (rng() < 0.7) b.add('dark', PLAIN, place(x + (s * w) / 2, h * 0.52, z + u, 0, 0.06, 0.95, 0.7), { color: DIM });
  }
  b.add('dark', PLAIN, place(x + range(rng, -w / 4, w / 4), 0, z - d / 2, 0, 1.1, 2, 0.06), { color: DIM });
}
