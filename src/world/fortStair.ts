// The ward's stair to the north rampart: a dog-leg. Flight A climbs westward from the gate end to a flat landing,
// flight B turns back eastward against the wall to the walk. Both stand on piers with arched bays beneath
// (an undercroft you can walk into), instead of a solid wedge; rails and lamps edge the open sides.
import { place } from './batch';
import { archHeight, pishtaq } from './shapes';
import { banner } from './fortDetail';
import { colour, cs, type Kit } from './fortKit';
import { FORT_BOUNDS, RAMPART, THICK } from './fortLayout';

const RISE = 0.4;
const TREAD = 0.5;
const WALL = FORT_BOUNDS.north - THICK;
export const NORTH_STAIR = {
  /** Flight A starts here (x) and runs west; flight B runs east from the landing's west end. */
  startX: -88,
  landing: { x0: -100.2, x1: -97, y: 7.2 },
  a: { z0: WALL - 5, z1: WALL - 2.5 },
  b: { z0: WALL - 2.5, z1: WALL },
} as const;
const BAY = { steps: 6, pier: 2, minCeiling: 2.6, maxOpening: 4.4, width: 2.0 };
/** No rail on steps this low: he steps off them, and the garrison's way from the stair's foot to the ward passes there. */
const UNRAILED = 1;
const STONE = '#c9a07a';
const TRIM = '#e0bd92';

interface Step {
  x0: number;
  x1: number;
  top: number;
}

function flightA(): Step[] {
  const n = Math.round(NORTH_STAIR.landing.y / RISE);
  return Array.from({ length: n }, (_, i) => ({ x0: NORTH_STAIR.startX - TREAD * (i + 1), x1: NORTH_STAIR.startX - TREAD * i, top: RISE * (i + 1) }));
}

function flightB(): Step[] {
  const { landing } = NORTH_STAIR;
  const n = Math.round((RAMPART - landing.y) / RISE);
  // From where flight A arrives: steps across the landing would stand in the turn, and their rail across it.
  return Array.from({ length: n }, (_, i) => ({ x0: landing.x1 + TREAD * i, x1: landing.x1 + TREAD * (i + 1), top: landing.y + RISE * (i + 1) }));
}

export function addNorthStair(kit: Kit): void {
  const { a, b, landing } = NORTH_STAIR;
  flight(kit, flightA(), a.z0, a.z1);
  flight(kit, flightB(), b.z0, b.z1);
  const slab: [number, number, number, number, number, number] = [landing.x0, landing.y - 0.5, a.z0, landing.x1, landing.y, b.z1];
  kit.solid(slab, 'sandstone', STONE, { tag: 'fort-stair', grime: 0.4 });
  for (const x of [landing.x0 + 0.4, landing.x1 - 0.4]) for (const z of [a.z0 + 0.4, b.z1 - 0.4]) kit.solid(cs(x, 0, z, 0.8, landing.y - 0.5, 0.8), 'sandstone', STONE, { tag: 'fort-stair', grime: 0.5 });
  // Set in 5 mm from the top step, which stands as high as the floor and would share its edge.
  kit.skin([landing.x0 + 0.005, landing.y, a.z0, landing.x1, landing.y + 0.04, b.z1], 'marble', '#e8d4b0');
  undercroftArch(kit, (landing.x0 + landing.x1) / 2, a.z0, landing.x1 - landing.x0 - 1.6, landing.y - 0.55, 'z-');
  undercroftArch(kit, landing.x0, (a.z0 + b.z1) / 2, b.z1 - a.z0 - 1.6, landing.y - 0.55, 'x-');
  rail(kit, [landing.x0, a.z0 - 0.1, landing.x1, a.z0 + 0.1], landing.y);
  rail(kit, [landing.x0 - 0.1, a.z0, landing.x0 + 0.1, b.z1], landing.y);
  lamp(kit, landing.x0 + 0.5, a.z0 + 0.3, landing.y);
  lamp(kit, landing.x1 - 0.5, a.z0 + 0.3, landing.y);
  banner(kit, landing.x0 + 0.9, landing.y + 1.6, b.z1, 0, -1, 1.4, 3.4, '#2c4a7a');
}

/** One flight: bays of `BAY.steps` steps, each led by a pier and carried over an arched opening once it is high enough. */
function flight(kit: Kit, steps: Step[], z0: number, z1: number): void {
  steps.forEach((s, i) => {
    const inChunk = i % BAY.steps;
    const first = steps[i - inChunk + BAY.pier] ?? s;
    const ceiling = Math.min(BAY.maxOpening, first.top - 0.5);
    const lo = Math.min(s.x0, s.x1);
    const hi = Math.max(s.x0, s.x1);
    const open = inChunk >= BAY.pier && ceiling >= BAY.minCeiling;
    kit.solid([lo, open ? ceiling : 0, z0, hi, s.top, z1], 'sandstone', i % 2 ? '#d2aa82' : STONE, { tag: 'fort-stair', grime: 0.5 });
    kit.skin([lo, s.top, z0, hi, s.top + 0.05, z0 + 0.2], 'sandstone', '#e6c9a0');
    if (s.top > UNRAILED) rail(kit, [lo - 0.02, z0 - 0.04, hi + 0.02, z0 + 0.14], s.top);
    if (inChunk === BAY.pier && open) {
      const centre = (first.x0 + first.x1) / 2 + (((steps[i + 3] ?? s).x0 + (steps[i + 3] ?? s).x1) / 2 - (first.x0 + first.x1) / 2) / 2;
      undercroftArch(kit, centre, z0, BAY.width, ceiling, 'z-');
    }
  });
}

/** A pointed arch frame round an open bay, drawn on a face: `dir` says which way it faces ('z-' south, 'x-' west). */
function undercroftArch(kit: Kit, x: number, z: number, width: number, height: number, dir: 'z-' | 'x-'): void {
  const spring = height - 0.05 - archHeight(width, 0);
  if (spring < 0.5) return;
  const frame = pishtaq(width - 0.01, spring, 0.2, 0.15); // short of the ends of the stair it frames
  kit.deco((batch) => {
    const turn = dir === 'z-' ? Math.PI : -Math.PI / 2;
    const m = place(x, 0, z, turn).multiply(place(0, 0, 0.005)); // proud of the wall it frames
    batch.add('sandstone', frame, m, { color: colour(TRIM), worldUV: true });
  });
}

/** A lattice rail, waist high on the floor at `y`, that he cannot walk through. */
function rail(kit: Kit, [x0, z0, x1, z1]: [number, number, number, number], y: number): void {
  kit.solid([x0, y, z0, x1, y + 0.9, z1], 'jali', TRIM, { tag: 'fort-rail' });
}

function lamp(kit: Kit, x: number, z: number, y: number): void {
  kit.skin(cs(x, y, z, 0.4, 1.3, 0.4), 'sandstone', TRIM);
  kit.skin(cs(x, y + 1.3, z, 0.3, 0.3, 0.3), 'glow', '#ffffff');
}
