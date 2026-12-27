// What makes the audience hall the dark one: saltpetre in sacks among its rugs, heavy curtains down across its open
// front but for one bay with a lattice, and over the tallest heap a broken lattice in the roof.
import { cs, type Kit } from './fortKit';
import { HALL } from './fortPalaceRooms';
import { layCourse, laySack } from './sacks';

/** Its open front: six bays between seven piers. */
export const HALL_FRONT = { line: -14.355, from: -149.4, to: -132.295, bays: 6 } as const;
/** Half a pier, m: a curtain hangs from one to the next. */
const PIER = 0.3;
const HIGH = 3.6;
const SILL = 0.9;
/** Under the lattice a fall ends in straw-packed sacks and hurts nobody (player/body.ts goes by the tag). */
const SOFT_TAG = 'fort-sacks.straw';

/** Jute in a hall with no lamps: greyed, or the light from the roof hole turns it orange. */
const JUTE = ['#6a6254', '#5d564a', '#726a5a'];
/** Mukund's is paler, or from behind it is a black hole in the skirt of his coat. */
const SEAT_JUTE = '#8a867a';
const CURTAIN = '#2a1518';
/** Daylight as it looks through the lattice. */
const DAY = '#b8d4ff';

/** Stacks of sacks: centre, footprint and how many courses of 0.4 m. None stands in the way from door to window. */
const HEAPS: readonly (readonly [x: number, z: number, w: number, d: number, courses: number])[] = [
  [-146.2, -17.4, 2.2, 1.0, 4], [-147.9, -23.6, 1.6, 1.6, 4], [-143.6, -21.9, 1.0, 1.8, 3], [-141.4, -16.4, 1.0, 2.0, 4],
  [-134.0, -23.6, 1.6, 1.4, 4], [-136.4, -22.6, 2.0, 1.0, 2], [-148.3, -16.2, 1.2, 1.4, 2], [-133.6, -17.0, 0.9, 1.6, 2],
];

export function hallStores(kit: Kit): void {
  for (const [x, z, w, d, courses] of HEAPS) heap(kit, x, z, w, d, courses, 'fort-sacks');
  const { x0, x1, z0, z1 } = HALL.lattice;
  heap(kit, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 0.5, z1 - z0 + 0.5, 4, SOFT_TAG);
  // The one Mukund sits on: no collider, so that he is not stood on top of it.
  // Small and well under him, so that the skirt of his coat falls over it from behind.
  kit.deco((batch) => laySack(batch, [HALL.seat[0], 0, HALL.seat[1] + 0.06], 0, [0.44, 0.42, 0.3], SEAT_JUTE));
}

/** Courses of sacks, each laid a little in from the one below; what stops a man is one plain block a course. */
function heap(kit: Kit, x: number, z: number, w: number, d: number, courses: number, tag: string): void {
  const rise = 0.4;
  for (let i = 0; i < courses; i++) {
    const [dx, dz] = [((i % 3) - 1) * 0.04, (((i + 1) % 3) - 1) * 0.04];
    const at = [x + dx, i * rise, z + dz] as const;
    const size = [w - i * 0.06, rise, d - i * 0.06] as const;
    kit.collide(cs(...at, ...size), tag);
    kit.deco((batch) => layCourse(batch, at, size, i, JUTE));
  }
}

export function hallScreens(kit: Kit): void {
  const { line, from, to, bays } = HALL_FRONT;
  const bay = (to - from) / bays;
  for (let i = 0; i < bays; i++) {
    const [x, width] = [from + bay * (i + 0.5), bay - 2 * PIER];
    if (i === HALL.window) lattice(kit, x, line, width);
    else curtain(kit, x, line, width);
  }
}

/** A quilted hanging, tied down: it stops a man as it stops the light. */
function curtain(kit: Kit, x: number, z: number, width: number): void {
  kit.solid(cs(x, 0, z, width, HIGH, 0.12), 'cloth', CURTAIN, { tag: 'fp-hall.screen' });
  for (const y of [0.25, HIGH - 0.5]) kit.skin(cs(x, y, z, width, 0.07, 0.15), 'brass', '#8a6a3a');
}

/** A stone lattice over a sill. The bit of bright sky behind it draws one of the fort's pooled lamps to the window. */
function lattice(kit: Kit, x: number, z: number, width: number): void {
  kit.solid(cs(x, 0, z, width, SILL, 0.3), 'sandstone', '#d9b48a', { tag: 'fp-hall.screen' });
  kit.solid(cs(x, SILL, z, width, HIGH - SILL, 0.08), 'jali', '#d9b48a', { tag: 'fp-hall.screen' });
  kit.skin(cs(x, 2.6, z + 0.12, 0.3, 0.3, 0.02), 'glow', DAY);
}

/** On the roof: a low kerb round the hole, and what is left of the lattice that covered it. */
export function brokenLattice(kit: Kit, roof: number): void {
  const { x0, x1, z0, z1 } = HALL.lattice;
  const kerb = 0.14;
  for (const box of [[x0 - 0.2, z0 - 0.2, x1 + 0.2, z0], [x0 - 0.2, z1, x1 + 0.2, z1 + 0.2], [x0 - 0.2, z0, x0, z1], [x1, z0, x1 + 0.2, z1]]) {
    kit.solid([box[0], roof, box[1], box[2], roof + kerb, box[3]], 'sandstone', '#d9b48a', { tag: 'fort-lattice' });
  }
  kit.skin([x0, roof + kerb, z0, x0 + 0.5, roof + kerb + 0.04, z1], 'jali', '#d9b48a');
  kit.skin([x1 - 0.3, roof + kerb, z1 - 0.7, x1, roof + kerb + 0.04, z1], 'jali', '#d9b48a');
  for (const u of [0.75, 1.05]) kit.skin([x0 + u, roof + kerb, z0, x0 + u + 0.05, roof + kerb + 0.03, z0 + 0.45 + u / 3], 'sandstone', '#b9946e');
}
