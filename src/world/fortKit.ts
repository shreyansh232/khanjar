// The fort is described once, as a list of box pieces; the same list becomes the visual meshes and the
// colliders, so what you see is exactly what stops you. Non-box ornament (arches, domes, lamps) is queued
// as `deco` closures that draw into the batch and never collide.
import { Color, type BufferGeometry } from 'three';
import type { Round } from '../core/collision';
import { place, type Batcher } from './batch';
import type { Flame } from './flames';
import { discBoxes, type BoxSpec } from './fortLayout';
import type { MaterialKey } from './materials';
import { roundPillar, UNIT_BOX, UNIT_CYLINDER } from './shapes';

/** Collision role of a piece: none (ornament), prop (blocks; low tops are stepped onto) or roof (climbable mass). */
export type Hit = 'none' | 'prop' | 'roof';

export interface Piece {
  readonly box: BoxSpec;
  /** Null for a collider whose visual is drawn elsewhere (a chhatri's pillars). */
  readonly mat: MaterialKey | null;
  readonly color: Color;
  readonly hit: Hit;
  readonly tag: string;
  readonly grime: number;
  /** Drawn in place of the box and stretched to it: a shape one metre each way, standing on y = 0. It collides as the box. */
  readonly shape: BufferGeometry;
  /** The true circle of a round collider: walking into it goes by this, standing on it by the box. */
  readonly circle?: Round;
}

export interface PieceOptions {
  hit?: Hit;
  tag?: string;
  grime?: number;
  /** An upright cylinder: barrels, wells. */
  round?: boolean;
  shape?: BufferGeometry;
  circle?: Round;
}

const COLOURS = new Map<string, Color>();
export function colour(hex: string): Color {
  let c = COLOURS.get(hex);
  if (!c) COLOURS.set(hex, (c = new Color(hex)));
  return c;
}

/** Box from its centre on the ground plane: centre x/z, bottom y, size. */
export function cs(cx: number, y: number, cz: number, sx: number, sy: number, sz: number): BoxSpec {
  return [cx - sx / 2, y, cz - sz / 2, cx + sx / 2, y + sy, cz + sz / 2];
}

/** Doors the mission opens: drawn by game/doors.ts as their own meshes, so they are left out of the fort batch. */
export const OPENABLE_DOORS: ReadonlySet<string> = new Set(['fort-postern', 'fort-daftar-back']);

/** Tag of the cell door's bars: pieces the fort batch leaves out, so the mission can hide or swing them when the door is unlocked (`cellBars()` in fortModel.ts). */
export const CELL_BARS = 'fort-cell-bars';

/** Fittings that belong on an openable door's leaf (iron studs, straps, a ring): tagged `<door tag>.fittings`, left out of the batch so the mission can hang them on the swinging leaf (`doorFittings()` in fortModel.ts). */
export const FITTINGS_SUFFIX = '.fittings';

export class Kit {
  readonly pieces: Piece[] = [];
  readonly decos: Array<(batch: Batcher) => void> = [];
  readonly flames: Flame[] = [];

  add(box: BoxSpec, mat: MaterialKey | null, color: string | Color, opts: PieceOptions = {}): void {
    const c = typeof color === 'string' ? colour(color) : color;
    this.pieces.push({
      box, mat, color: c, hit: opts.hit ?? 'none', tag: opts.tag ?? 'fort-prop', grime: opts.grime ?? 0,
      shape: opts.shape ?? (opts.round ? UNIT_CYLINDER : UNIT_BOX), circle: opts.circle,
    });
  }

  /** A solid you bump into (and step onto when low). */
  solid(box: BoxSpec, mat: MaterialKey, color: string | Color, opts: PieceOptions = {}): void {
    this.add(box, mat, color, { ...opts, hit: 'prop' });
  }

  /** Climbable masonry whose top counts as a roof. `tag` is the building id the ledge system looks up. */
  mass(box: BoxSpec, mat: MaterialKey, color: string | Color, tag: string, grime = 0.8): void {
    this.add(box, mat, color, { hit: 'roof', tag, grime });
  }

  /** Visual only. */
  skin(box: BoxSpec, mat: MaterialKey, color: string | Color, opts: PieceOptions = {}): void {
    this.add(box, mat, color, { ...opts, hit: 'none' });
  }

  /** Collision only: the visual is a deco (shapes the box approximates). */
  collide(box: BoxSpec, tag: string, hit: Hit = 'prop'): void {
    this.add(box, null, '#ffffff', { hit, tag });
  }

  /** Collision for something round: the boxes that make up its disc, each carrying its circle. */
  collideRound(circle: Round, y0: number, y1: number, tag: string): void {
    for (const box of discBoxes(circle, y0, y1)) this.add(box, null, '#ffffff', { hit: 'prop', tag, circle });
  }

  /** Open fire standing on (x, y, z); drawn by flames.ts. */
  flame(x: number, y: number, z: number, height: number, smokes = false): void {
    this.flames.push({ at: [x, y, z], height, smokes });
  }

  /** Runs `build` with everything it adds raised by `dy` (furnishing an upper floor). */
  lift(dy: number, build: () => void): void {
    const start = this.pieces.length;
    const lit = this.flames.length;
    build();
    for (let i = lit; i < this.flames.length; i++) {
      const { at: [x, y, z], ...rest } = this.flames[i];
      this.flames[i] = { at: [x, y + dy, z], ...rest };
    }
    for (let i = start; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      const [a, b, c, d, e, f] = p.box;
      this.pieces[i] = { ...p, box: [a, b + dy, c, d, e + dy, f] };
    }
  }

  deco(draw: (batch: Batcher) => void): void {
    this.decos.push(draw);
  }

  draw(batch: Batcher): void {
    for (const p of this.pieces) {
      if (!p.mat || OPENABLE_DOORS.has(p.tag) || p.tag === CELL_BARS || p.tag.endsWith(FITTINGS_SUFFIX)) continue;
      const [x0, y0, z0, x1, y1, z1] = p.box;
      const matrix = place((x0 + x1) / 2, y0, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0);
      const round = p.shape === UNIT_CYLINDER && p.mat !== 'wood'; // wood is laid along its grain
      batch.add(p.mat, round ? roundPillar(x1 - x0, y1 - y0) : p.shape, matrix, { color: p.color, worldUV: !round, ownUV: round, grime: p.grime });
    }
    for (const d of this.decos) d(batch);
  }
}
