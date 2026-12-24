// Builds the city's edge from edgeLine.ts. Each run stops a body at the ground, and an unseen wall behind the same line
// stops a leaper.
import type { BoxSpec } from '../fortLayout';
import { cs } from '../fortKit';
import { createRng, range } from '../rand';
import { STONE, tint, type CityKit } from './cityKit';
import { EDGE_RUNS, LOFTY, strip, type EdgeSide, type Run } from './edgeLine';
import { loftyHouse } from './lofty';
import type { TreeSpec } from './trees';
import { OUTWARD, type Side } from './types';

/** Height of the unseen walls: no jump from any roof clears it. */
export const GUARD = 30;
const WALL = 0.8;
const THICK = 1.4;
/** How far behind a run's face its unseen wall starts: a house is its own stop, so there only a leaper needs one. */
const behind = (run: Run): number => (run.deep ? 0.25 : WALL);

/** Trees in the plots behind the walls, seen over them. */
export const PLOT_TREES: readonly TreeSpec[] = [
  { species: 'neem', x: -141, z: 143, h: 9.5 }, { species: 'neem', x: -116, z: 145, h: 10.5 }, { species: 'palm', x: -112, z: 142, h: 10 }, { species: 'neem', x: -79, z: 145, h: 9 },
  { species: 'pipal', x: -40, z: 145.5, h: 11 }, { species: 'neem', x: -7, z: 144, h: 9 }, { species: 'neem', x: 16, z: 145, h: 9.5 }, { species: 'neem', x: 36, z: 145, h: 10 }, { species: 'neem', x: 65, z: 146, h: 9.5 },
  { species: 'neem', x: 109, z: 90, h: 9.5 }, { species: 'neem', x: 105, z: 47, h: 9 }, { species: 'palm', x: 104, z: 52, h: 10 }, { species: 'neem', x: 107, z: 122, h: 9.5 }, { species: 'neem', x: 106, z: 131, h: 8.5 },
  { species: 'neem', x: 44, z: -130, h: 9 }, { species: 'neem', x: 16, z: -128, h: 10 }, { species: 'palm', x: 12, z: -126.5, h: 9.5 }, { species: 'neem', x: -7, z: -128, h: 9.5 }, { species: 'neem', x: -30, z: -130, h: 10 },
  { species: 'neem', x: -57, z: -129, h: 9 },
];

export function addEdgeRuns(kit: CityKit): void {
  for (const [side, runs] of EDGE_RUNS) {
    runs.forEach((run, i) => {
      const lofty = LOFTY.find((h) => h.id === `edge-${side}${i}`);
      if (lofty) loftyHouse(kit, lofty, OPPOSITE[side]);
      else gardenWall(kit, side, run);
      kit.collide(strip(side, run.from, run.to, run.at, behind(run), behind(run) + THICK, lofty ? run.h : 0, GUARD), 'bounds');
    });
    // By place, not by the order they are written in: the south side is listed from the far end back.
    const along = [...runs].sort((a, b) => a.from - b.from);
    for (let i = 1; i < along.length; i++) if (along[i - 1].to === along[i].from) link(kit, side, along[i - 1], along[i]);
  }
  corner(kit);
}

/** Where the north side meets the west one, each unseen wall stops at its own run's end: this is the piece between. */
function corner(kit: CityKit): void {
  const [north, west] = (['n', 'w'] as const).map((side) => EDGE_RUNS.find(([s]) => s === side)![1].at(-1)!);
  kit.collide([north.to, 0, west.to, west.at + behind(west) + THICK, GUARD, north.at + behind(north) + THICK], 'bounds');
}

const OPPOSITE: Record<EdgeSide, Side> = { n: 's', w: 'e', s: 'n' };

/** Where one run stands further out than its neighbour and no house fills the corner, a wall across joins them. */
function link(kit: CityKit, side: EdgeSide, a: Run, b: Run): void {
  const out = OUTWARD[side].x + OUTWARD[side].z;
  const inner = (a.at - b.at) * out < 0 ? a : b;
  const outer = inner === a ? b : a;
  const u = a.to;
  // The wall stands on the inner run's side of the corner, so the outer yard keeps its full width.
  const [u0, u1] = inner === a ? [u - WALL, u] : [u, u + WALL];
  const across = (from: number, to: number, y0: number, y1: number): BoxSpec => strip(side, u0, u1, from, 0, (to - from) * out, y0, y1);
  // Built from the back of the inner wall, which stands already: two coats of lime in one plane would flicker.
  const back = inner.at + out * WALL;
  if (!inner.deep && (outer.at - back) * out > 0) kit.solid(across(back, outer.at, 0, Math.max(inner.h, outer.deep ? 0 : outer.h)), 'plaster', '#d2b184', { tag: 'garden-wall', grime: 1 });
  // The unseen wall runs on to the outer run's: ending at its face it left a slot over that wall's coping.
  kit.collide(across(inner.at, outer.at + out * (behind(outer) + THICK), inner.deep ? inner.h : 0, GUARD), 'bounds');
}

/** Brick and mud wall, plastered long ago: piers, a sloping cap, breaks in the coping, bare patches. */
function gardenWall(kit: CityKit, side: EdgeSide, { at, from, to, h }: Run): void {
  const rng = createRng(Math.round(from * 7 + at));
  for (let u = from; u < to - 0.1;) {
    // The last length takes the remainder, so no sliver is left over.
    const len = to - u < 9 ? to - u : range(rng, 5, 8);
    const top = h + range(rng, -0.25, 0.25);
    const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): BoxSpec => strip(side, u0, u1, at, v0, v1, y0, y1);
    kit.solid(box(u, u + len, 0, WALL, 0, top), 'plaster', `#${tint('#d9b98c', range(rng, 0.88, 1.04)).getHexString()}`, { tag: 'garden-wall', grime: 1 });
    kit.skin(box(u, u + len, -0.15, WALL + 0.15, top, top + 0.18), 'brick', '#deaf8e');
    kit.skin(box(u, u + 0.7, -0.27, 0.03, 0, top + 0.1), 'brick', '#deaf8e');
    for (let i = 0; i < 3; i++) {
      const [mid, wide, y] = [u + len / 2 + range(rng, -0.4, 0.4) * len, range(rng, 0.6, 2), range(rng, 0, h * 0.6)];
      kit.skin(box(Math.max(u, mid - wide / 2), Math.min(u + len, mid + wide / 2), -0.027, 0.003, y, y + range(rng, 0.4, 1.3)), 'brick', '#d9a988');
    }
    u += len;
  }
}

/** The stout corner post where a wall ends against open ground. */
export function wallEnd(kit: CityKit, x: number, z: number, h: number): void {
  kit.solid(cs(x, 0, z, 1.3, h, 1.3), 'brick', '#deaf8e', { tag: 'garden-wall', grime: 1 });
  kit.skin(cs(x, h, z, 1.6, 0.2, 1.6), 'sandstone', STONE.buff);
}
