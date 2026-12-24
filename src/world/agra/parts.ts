// Masonry the districts share: flights of steps, rows of arches (blind, or opening into real shops), and market cloth.
import { Color, Matrix4, type BufferGeometry } from 'three';
import { place, type Batcher } from '../batch';
import { colour, cs } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import type { Vec2 } from '../layout';
import type { MaterialKey } from '../materials';
import { DYES } from '../props';
import { pick, range, type Rng } from '../rand';
import { againstWall, UNIT_BOX, UNIT_GROUND, UNIT_PLANE, archHeight, archPanel, pishtaq } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { cuspedScreen } from './forms';
import { OUTWARD, type Rect, type Side } from './types';

export interface Flight {
  /** Direction you climb. */
  readonly up: Side;
  /** Ground covered: the low edge to the high edge along `up`, and the full width. */
  readonly rect: Rect;
  readonly y0: number;
  readonly y1: number;
  readonly mat?: MaterialKey;
  readonly color?: string;
}

/** A solid flight of steps, each low enough to walk up. */
export function steps(kit: CityKit, f: Flight, tag = 'steps'): void {
  const n = Math.ceil((f.y1 - f.y0) / 0.32);
  const [x0, z0, x1, z1] = f.rect;
  const d = OUTWARD[f.up];
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const top = f.y0 + ((f.y1 - f.y0) * (i + 1)) / n;
    const lerp = (lo: number, hi: number, t: number): number => lo + (hi - lo) * t;
    const box: BoxSpec = d.x !== 0
      ? [d.x > 0 ? lerp(x0, x1, a) : x0, top - (f.y1 - f.y0) / n - 0.02, z0, d.x > 0 ? x1 : lerp(x1, x0, a), top, z1]
      : [x0, top - (f.y1 - f.y0) / n - 0.02, d.z > 0 ? lerp(z0, z1, a) : z0, x1, top, d.z > 0 ? z1 : lerp(z1, z0, a)];
    kit.solid([box[0], Math.max(0, box[1]), box[2], box[3], box[4], box[5]], f.mat ?? 'sandstone', f.color ?? '#c98a68', { tag });
  }
}

/** A wall's frame: +Z out of the wall, x to the right seen from outside, origin at (x, y, z). */
function wallFrame(side: Side, x: number, y: number, z: number): Matrix4 {
  const n = OUTWARD[side];
  return place(x, y, z, Math.atan2(n.x, n.z));
}

/** What stands in an arch: shadow, a room, a wall set back, a pierced stone screen, or wooden leaves. */
type Filling = 'dark' | 'interior' | 'niche' | 'screen' | 'door';

export interface ArchRow {
  readonly side: Side;
  /** The wall face: its coordinate across, and its run along (world x or z). */
  readonly line: number;
  readonly from: number;
  readonly to: number;
  readonly y: number;
  /** Bay width and clear opening. */
  readonly bay: number;
  readonly open: number;
  readonly spring: number;
  readonly color: string;
  readonly trim?: string;
  /** One filling for the whole row, or several taken in turn. */
  readonly shade?: Filling | readonly Filling[];
  /** Stone of the wall behind a niche. */
  readonly wall?: MaterialKey;
  readonly cusped?: boolean;
  readonly depth?: number;
}

/** Arched recesses along a wall, framed in stone with a real jamb in front of whatever fills them. */
export function archRow(kit: CityKit, r: ArchRow): void {
  const n = OUTWARD[r.side];
  const count = Math.max(1, Math.floor((r.to - r.from) / r.bay));
  const pitch = (r.to - r.from) / count;
  const depth = r.depth ?? 0.22;
  const border = Math.min(0.32, (pitch - r.open) / 2);
  /** Bare wall left between two frames, where a pilaster of the row's own stone stands. */
  const between = pitch - r.open - border * 2;
  const arch = r.cusped ? cuspedScreen(r.open, r.spring, border, depth) : { frame: againstWall(pishtaq(r.open, r.spring, border, depth)), line: null };
  const panel = archPanel(r.open + 0.1, r.spring);
  const fillings = typeof r.shade === 'object' ? r.shade : [r.shade ?? 'interior'];
  kit.deco((batch) => {
    for (let i = 0; i < count; i++) {
      const u = r.from + pitch * (i + 0.5);
      const at = n.x !== 0 ? wallFrame(r.side, r.line, r.y, u) : wallFrame(r.side, u, r.y, r.line);
      fill(batch, fillings[i % fillings.length], r, panel, at);
      batch.add('sandstone', arch.frame, at, { color: colour(r.trim ?? r.color), worldUV: true });
      if (arch.line) batch.add('marble', arch.line, at, { color: colour(STONE.white) });
      if (between > 0.1) batch.add('sandstone', UNIT_BOX, at.clone().multiply(place(pitch / 2, 0, depth / 2, 0, Math.min(0.24, between), archHeight(r.open, r.spring) + 0.5, depth)), { color: colour(r.color), worldUV: true });
    }
  });
}

function fill(batch: Batcher, what: Filling, r: ArchRow, panel: BufferGeometry, at: Matrix4): void {
  const flat = at.clone().multiply(place(0, 0, 0.015));
  const deep = (c: string, by: number): Color => colour(c).clone().multiplyScalar(by);
  if (what === 'dark' || what === 'interior') batch.add(what, panel, flat, { color: colour('#ffffff') });
  else if (what === 'niche') batch.add(r.wall ?? 'sandstone', panel, flat, { color: deep(r.color, 0.72), worldUV: true });
  else if (what === 'screen') batch.add('jali', panel, flat, { color: deep(r.trim ?? r.color, 0.9) });
  else {
    batch.add('wood', panel, flat, { color: colour('#7a5a42'), worldUV: true });
    const h = archHeight(r.open, r.spring);
    batch.add('timber', UNIT_BOX, at.clone().multiply(place(0, 0, 0.03, 0, 0.07, h - 0.05, 0.05)), { color: colour('#5b4231') });
    for (const y of [0.12, r.spring * 0.55, r.spring * 0.98]) batch.add('timber', UNIT_BOX, at.clone().multiply(place(0, y, 0.025, 0, r.open - 0.04, 0.1, 0.04)), { color: colour('#664a37') });
  }
}

/** A cloth shade on four poles over a market pitch, sagging between them; the poles are solid. */
export function marketShade(kit: CityKit, x: number, z: number, w: number, d: number, h: number, rng: Rng): void {
  const cloth = pick(rng, DYES).clone().lerp(new Color('#d9c39a'), range(rng, 0.1, 0.5));
  const stripe = pick(rng, DYES);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [px, pz] = [x + (sx * w) / 2, z + (sz * d) / 2];
    kit.solid([px - 0.05, 0, pz - 0.05, px + 0.05, h, pz + 0.05], 'wood', '#8f6f50', { tag: 'pole' });
  }
  const slope = range(rng, 0.08, 0.16);
  kit.deco((batch) => {
    for (const s of [-1, 1]) {
      const half = place(x + (s * w) / 4, h - (slope * w) / 8, z).multiply(new Matrix4().makeRotationZ(s * slope));
      batch.add('cloth', UNIT_GROUND, half.clone().multiply(place(0, 0, 0, 0, w / 2 + 0.06, 1, d + 0.2)), { color: cloth });
      batch.add('cloth', UNIT_GROUND, half.clone().multiply(place(0, 0.006, 0, 0, 0.3, 1, d + 0.2)), { color: stripe });
    }
    for (const sz of [-1, 1]) batch.add('cloth', UNIT_PLANE, place(x, h - 0.16, z + (sz * (d + 0.2)) / 2, 0, w, 0.26, 1), { color: stripe });
  });
}

/** Boards from roof to roof over a street, resting well in on both. Same build as the bazaar's own bridges. */
export function plank(kit: CityKit, from: Vec2, to: Vec2, y: number): void {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dz) + 1.4;
  const [cx, cz] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const alongX = Math.abs(dx) > Math.abs(dz);
  kit.collide(alongX ? cs(cx, y - 0.15, cz, length, 0.15, 1.2) : cs(cx, y - 0.15, cz, 1.2, 0.15, length), 'plank', 'roof');
  const base = place(cx, y + 0.012, cz, Math.atan2(dx, dz)); // lying on the roofs, not let into them
  kit.deco((batch) => {
    for (let i = 0; i < 4; i++) batch.add('wood', UNIT_BOX, base.clone().multiply(place(-0.45 + i * 0.3, -0.06, 0, 0, 0.28, 0.06, length - (i % 2) * 0.3)), { color: colour(['#a8845e', '#97754f', '#b08c66', '#9c7a56'][i]) });
    for (const x of [-0.4, 0.4]) batch.add('wood', UNIT_BOX, base.clone().multiply(place(x, -0.15, 0, 0, 0.12, 0.09, length)), { color: colour('#7a5c40') });
  });
}

/** Paving or beaten ground laid over the earth. */
export function floor(kit: CityKit, [x0, z0, x1, z1]: Rect, y: number, mat: MaterialKey, color: string): void {
  kit.deco((batch) => batch.add(mat, UNIT_GROUND, place((x0 + x1) / 2, y, (z0 + z1) / 2, 0, x1 - x0, 1, z1 - z0), { color: colour(color), worldUV: true }));
}
