// Turns a room-block description into masonry: walls with real door openings, partitions, floors and
// ceilings, stairs, the roof slab (with holes for skylights) — all as Kit pieces, so colliders and visuals
// are one list. Decoration (windows, lamps, furniture) lives in fortDress.ts and fortFurnish.ts.
import type { BoxSpec } from './fortLayout';
import type { Kit } from './fortKit';
import type { MaterialKey } from './materials';
import type { BuildingSpec } from './layout';

export type SideKey = 'n' | 'e' | 's' | 'w';
/** A door opening, centred at `at` along its wall (world x or z); `y0` lifts it to an upper floor. */
export interface Door {
  at: number;
  w?: number;
  y0?: number;
}
export const DOOR = { w: 1.8, h: 2.8 } as const;
export const STOREY = { ground: 3.6, slab: 0.3 } as const;
/** Top of the upper floor in two-storey blocks. */
export const UPPER_FLOOR = STOREY.ground + STOREY.slab;

export interface Side {
  /** False where another structure (the curtain wall, a neighbour, an arcade) closes the side. */
  wall: boolean;
  doors?: Door[];
  /** No wall of its own, but the structure it backs onto gets plaster lining on the room side. */
  lined?: boolean;
  /** Carries string courses so the side can be climbed; 'street' also gets a jharokha. */
  climb?: 'lane' | 'street';
  /** A stretch of it without handholds: something is built against the wall there (world X or Z). */
  bare?: [from: number, to: number];
}
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
export interface Part extends Rect {
  /** Partition walls are thin lines: one of the two extents is zero. */
  level?: 0 | 1;
  doors?: Door[];
}
export interface Floor extends Rect {
  mat: MaterialKey;
  color: string;
}
export interface Block extends Rect {
  id: string;
  /** Roof height. */
  h: number;
  storeys: 1 | 2;
  mat: BuildingSpec['style'];
  body: string;
  trim: string;
  /** Plaster colour of the room walls. */
  lining: string;
  thick?: number;
  n: Side;
  e: Side;
  s: Side;
  w: Side;
  parts?: Part[];
  floors?: Floor[];
  /** Holes in the upper floor (stair wells, double-height rooms) and in the roof (skylights). */
  floorVoids?: Rect[];
  roofVoids?: Rect[];
  /** No windows and no lamps inside. */
  unlit?: boolean;
}

export const PART_THICK = 0.4;
const ROOF_TONE = '#d3a073';
const CEILING_TONE = '#e6d6b8';

export const SIDES: readonly SideKey[] = ['n', 'e', 's', 'w'];
export const NORMALS: Record<SideKey, { x: number; z: number }> = { n: { x: 0, z: 1 }, e: { x: 1, z: 0 }, s: { x: 0, z: -1 }, w: { x: -1, z: 0 } };

export function thickOf(b: Block): number {
  return b.thick ?? 0.7;
}

/** Tag of a side's wall colliders; ledges.ts keys the climbable face on it. */
export function sideTag(b: Block, side: SideKey): string {
  return `${b.id}.${side}`;
}

export function blockSpec(b: Block, id = b.id): BuildingSpec {
  return { id, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0, h: b.h, style: b.mat };
}

/** One side of the block, as the building its climbable face belongs to. */
export function sideSpec(b: Block, side: SideKey): BuildingSpec {
  return { ...blockSpec(b, sideTag(b, side)), bare: b[side].bare };
}

/** Ceiling height of a storey (underside of the slab above it). */
export function ceilingOf(b: Block, level: 0 | 1): number {
  return b.storeys === 2 && level === 0 ? STOREY.ground : b.h - STOREY.slab;
}

/** Inner bounds of the room space: the footprint minus each wall's thickness. */
export function interiorOf(b: Block): Rect {
  const t = thickOf(b);
  return { x0: b.x0 + (b.w.wall ? t : 0), x1: b.x1 - (b.e.wall ? t : 0), z0: b.z0 + (b.s.wall ? t : 0), z1: b.z1 - (b.n.wall ? t : 0) };
}

type Cut = { u0: number; u1: number; y0: number; y1: number };

/** Doors as along-wall intervals with their vertical extent. */
function cuts(doors: Door[] = []): Cut[] {
  return doors
    .map((d): Cut => ({ u0: d.at - (d.w ?? DOOR.w) / 2, u1: d.at + (d.w ?? DOOR.w) / 2, y0: d.y0 ?? 0, y1: (d.y0 ?? 0) + DOOR.h }))
    .sort((a, b) => a.u0 - b.u0);
}

/** A wall run `u0..u1` along an axis, `c0..c1` across it, from y0 to y1, minus its door openings. */
export function wallRun(
  axis: 'x' | 'z', u0: number, u1: number, c0: number, c1: number, y0: number, y1: number, doors?: Door[],
): BoxSpec[] {
  const box = (a: number, b: number, lo: number, hi: number): BoxSpec => (axis === 'x' ? [a, lo, c0, b, hi, c1] : [c0, lo, a, c1, hi, b]);
  const out: BoxSpec[] = [];
  let cursor = u0;
  for (const cut of cuts(doors)) {
    if (cut.u0 > cursor) out.push(box(cursor, cut.u0, y0, y1));
    // The opening as far as it crosses this run: a door wholly over or under it leaves the run whole.
    const [sill, head] = [Math.max(y0, cut.y0), Math.min(y1, cut.y1)];
    if (sill >= head) out.push(box(cut.u0, cut.u1, y0, y1));
    else {
      if (sill > y0) out.push(box(cut.u0, cut.u1, y0, sill));
      if (head < y1) out.push(box(cut.u0, cut.u1, head, y1));
    }
    cursor = cut.u1;
  }
  if (u1 > cursor) out.push(box(cursor, u1, y0, y1));
  return out;
}

/** Cells of `r` not covered by any hole (a grid split, merged along x). */
export function slabRects(r: Rect, holes: Rect[] = []): Rect[] {
  const xs = [...new Set([r.x0, r.x1, ...holes.flatMap((h) => [h.x0, h.x1])])].filter((v) => v >= r.x0 && v <= r.x1).sort((a, b) => a - b);
  const zs = [...new Set([r.z0, r.z1, ...holes.flatMap((h) => [h.z0, h.z1])])].filter((v) => v >= r.z0 && v <= r.z1).sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let run: Rect | null = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cz = (zs[j] + zs[j + 1]) / 2;
      const hole = holes.some((h) => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1);
      if (hole) {
        if (run) out.push(run);
        run = null;
      } else if (run) run.x1 = xs[i + 1];
      else run = { x0: xs[i], x1: xs[i + 1], z0: zs[j], z1: zs[j + 1] };
    }
    if (run) out.push(run);
  }
  return out;
}

function slab(kit: Kit, r: Rect, y0: number, y1: number, mat: MaterialKey, color: string, tag: string, climbable: boolean): void {
  const box: BoxSpec = [r.x0, y0, r.z0, r.x1, y1, r.z1];
  if (climbable) kit.mass(box, mat, color, tag, 0);
  else kit.solid(box, mat, color, { tag });
}

function sideRun(b: Block, side: SideKey): BoxSpec[] {
  const t = thickOf(b);
  const inner = interiorOf(b);
  const doors = (side === 'n' ? b.n : side === 'e' ? b.e : side === 's' ? b.s : b.w).doors;
  switch (side) {
    case 'n': return wallRun('x', b.x0, b.x1, b.z1 - t, b.z1, 0, b.h, doors);
    case 's': return wallRun('x', b.x0, b.x1, b.z0, b.z0 + t, 0, b.h, doors);
    case 'e': return wallRun('z', inner.z0, inner.z1, b.x1 - t, b.x1, 0, b.h, doors);
    case 'w': return wallRun('z', inner.z0, inner.z1, b.x0, b.x0 + t, 0, b.h, doors);
  }
}

export function sideOf(b: Block, side: SideKey): Side {
  return b[side];
}

/** Walls, floors, partitions, roof. */
export function buildBlock(kit: Kit, b: Block): void {
  for (const side of SIDES) {
    if (!sideOf(b, side).wall) continue;
    for (const box of sideRun(b, side)) kit.mass(box, b.mat, b.body, sideTag(b, side), 0.9);
  }
  const room = interiorOf(b);
  for (const p of b.parts ?? []) addPartition(kit, b, p);
  if (b.storeys === 2) {
    for (const r of slabRects(room, b.floorVoids)) slab(kit, r, STOREY.ground, UPPER_FLOOR, 'plaster', CEILING_TONE, `${b.id}.floor`, false);
  }
  for (const r of slabRects(room, b.roofVoids)) slab(kit, r, b.h - STOREY.slab, b.h, 'plaster', ROOF_TONE, `${b.id}.roof`, true);
}

function addPartition(kit: Kit, b: Block, p: Part): void {
  const level = p.level ?? 0;
  const y0 = level === 0 ? 0 : UPPER_FLOOR;
  // Stopped 5 mm short, so its top never lies in one plane with a floor's or a wall's.
  const y1 = (level === 0 && b.storeys === 2 ? UPPER_FLOOR : ceilingOf(b, level)) - 0.005;
  const alongX = p.z1 - p.z0 < p.x1 - p.x0;
  const half = PART_THICK / 2;
  const runs = alongX
    ? wallRun('x', p.x0, p.x1, p.z0 - half, p.z0 + half, y0, y1, p.doors)
    : wallRun('z', p.z0, p.z1, p.x0 - half, p.x0 + half, y0, y1, p.doors);
  for (const box of runs) kit.solid(box, 'plaster', b.lining, { tag: `${b.id}.part` });
}

/** Stone steps climbing along an axis from `from` to `to`: each tread a solid column from `base` up to its height. */
export function stairRun(
  kit: Kit, dir: 'x' | 'z', from: number, to: number, across: [number, number], base: number, top: number,
  rise: number, mat: MaterialKey, color: string, tag = 'fort-stair',
): void {
  const n = Math.max(1, Math.round((top - base) / rise));
  const tread = (to - from) / n;
  for (let i = 1; i <= n; i++) {
    const [lo, hi] = [Math.min(from + tread * (i - 1), from + tread * i), Math.max(from + tread * (i - 1), from + tread * i)];
    const y = base + ((top - base) * i) / n;
    const box: BoxSpec = dir === 'x' ? [lo, base, across[0], hi, y, across[1]] : [across[0], base, lo, across[1], y, hi];
    kit.solid(box, mat, color, { tag, grime: 0.3 });
  }
}

/** Floor finishes on the ground and timber beams under every ceiling. */
export function finishBlock(kit: Kit, b: Block): void {
  for (const f of b.floors ?? []) kit.skin([f.x0, 0, f.z0, f.x1, 0.03, f.z1], f.mat, f.color);
  const r = interiorOf(b);
  const levels: Array<0 | 1> = b.storeys === 2 ? [0, 1] : [0];
  for (const level of levels) {
    const ceil = ceilingOf(b, level);
    const alongX = r.x1 - r.x0 < r.z1 - r.z0;
    const span = alongX ? r.z1 - r.z0 : r.x1 - r.x0;
    const count = Math.floor(span / 1.6);
    for (let i = 0; i < count; i++) {
      const u = (alongX ? r.z0 : r.x0) + ((i + 0.5) * span) / count;
      const box: BoxSpec = alongX ? [r.x0, ceil - 0.22, u - 0.1, r.x1, ceil, u + 0.1] : [u - 0.1, ceil - 0.22, r.z0, u + 0.1, ceil, r.z1];
      kit.skin(box, 'wood', '#c8a47c');
    }
  }
}
