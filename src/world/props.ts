// Market goods built from simple primitives: pots, sacks, baskets, spice heaps,
// crates, carpets. Each helper adds pieces in a local frame given by `base`.
import { Color, ConeGeometry, CylinderGeometry, LatheGeometry, Matrix4, Vector2, type BufferGeometry } from 'three';
import { place, type Batcher } from './batch';
import type { MaterialKey } from './materials';
import { pick, range, type Rng } from './rand';
import { UNIT_BOX, UNIT_PLANE, UNIT_SPHERE } from './shapes';

/** Terracotta matka: round belly, narrow neck, lip. Height 1 from y = 0. */
const POT = new LatheGeometry(
  [[0, 0], [0.22, 0.02], [0.42, 0.25], [0.47, 0.45], [0.38, 0.72], [0.2, 0.86], [0.18, 0.95], [0.24, 1]]
    .map(([x, y]) => new Vector2(x, y)),
  12,
);
const SPICE_HEAP = new ConeGeometry(0.5, 1, 12, 1).translate(0, 0.5, 0);
const BASKET = new CylinderGeometry(0.5, 0.38, 1, 12, 1).translate(0, 0.5, 0);
const ROLL = new CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2);

export const DYES = ['#c0392b', '#e08a1e', '#283f86', '#e0b422', '#2f7048', '#a4296b', '#d2552a', '#5b2a86']
  .map((c) => new Color(c));
const SPICES = ['#b8321e', '#e3a51c', '#7a3e1a', '#c66a1c', '#5f6b2a', '#d8c27a'].map((c) => new Color(c));
const TERRACOTTA = ['#b2603c', '#9c4f30', '#c27450', '#8a4a30'].map((c) => new Color(c));
const WICKER = new Color('#b89462');
const JUTE = new Color('#c2a77a');
const BRASS = new Color(1, 1, 1);

/** Places geometry at local (x, y, z) with scale, relative to the `base` frame. */
export function piece(
  batch: Batcher, key: MaterialKey, geometry: BufferGeometry, base: Matrix4,
  at: [number, number, number], scale: [number, number, number], color: Color, ry = 0, worldUV = false,
): void {
  const local = place(at[0], at[1], at[2], ry, ...scale);
  batch.add(key, geometry, base.clone().multiply(local), { color, worldUV });
}

export function pot(batch: Batcher, base: Matrix4, x: number, y: number, z: number, size: number, rng: Rng): void {
  piece(batch, 'plain', POT, base, [x, y, z], [size * 0.8, size, size * 0.8], pick(rng, TERRACOTTA), rng() * 6);
}

export function brassPot(batch: Batcher, base: Matrix4, x: number, y: number, z: number, size: number, rng: Rng): void {
  piece(batch, 'brass', POT, base, [x, y, z], [size * 0.9, size, size * 0.9], BRASS, rng() * 6);
}

export function sack(batch: Batcher, base: Matrix4, x: number, y: number, z: number, rng: Rng): void {
  const s = range(rng, 0.4, 0.55);
  piece(batch, 'plain', UNIT_SPHERE, base, [x, y + s * 0.4, z], [s, s * 0.95, s * 0.8], JUTE, rng() * 6);
  // Open sacks show their grain or spice.
  piece(batch, 'plain', UNIT_SPHERE, base, [x, y + s * 0.82, z], [s * 0.7, s * 0.15, s * 0.55], pick(rng, SPICES));
}

export function spiceHeap(batch: Batcher, base: Matrix4, x: number, y: number, z: number, rng: Rng): void {
  const r = range(rng, 0.22, 0.3);
  piece(batch, 'plain', BASKET, base, [x, y, z], [r * 2.2, 0.08, r * 2.2], WICKER);
  piece(batch, 'plain', SPICE_HEAP, base, [x, y + 0.06, z], [r * 2, r * 1.3, r * 2], pick(rng, SPICES));
}

export function basket(batch: Batcher, base: Matrix4, x: number, y: number, z: number, rng: Rng): void {
  const s = range(rng, 0.35, 0.5);
  piece(batch, 'plain', BASKET, base, [x, y, z], [s, s * 0.6, s], WICKER);
  piece(batch, 'plain', UNIT_SPHERE, base, [x, y + s * 0.55, z], [s * 0.8, s * 0.25, s * 0.8], pick(rng, DYES));
}

export function crate(batch: Batcher, base: Matrix4, x: number, y: number, z: number, size: number, rng: Rng): void {
  piece(batch, 'wood', UNIT_BOX, base, [x, y, z], [size, size * 0.8, size], new Color('#c8a886'), rng() * 0.4, true);
}

export function rolledCarpet(batch: Batcher, base: Matrix4, x: number, y: number, z: number, length: number, rng: Rng): void {
  piece(batch, 'carpet', ROLL, base, [x, y + 0.12, z], [length, 0.24, 0.24], pick(rng, DYES).clone().lerp(new Color(1, 1, 1), 0.5));
}

/** A rug hung flat (e.g. over a stall's back rail). Local plane faces +Z. */
export function hangingCarpet(
  batch: Batcher, base: Matrix4, x: number, y: number, z: number, w: number, h: number, ry: number, rng: Rng,
): void {
  piece(batch, 'carpet', UNIT_PLANE, base, [x, y + h / 2, z], [w, h, 1], pick(rng, DYES).clone().lerp(new Color(1, 1, 1), 0.6), ry);
}

/** A loose cloth panel hanging from a line (sarees, dhotis drying). */
export function hangingCloth(batch: Batcher, base: Matrix4, x: number, top: number, z: number, w: number, h: number, ry: number, color: Color): void {
  piece(batch, 'cloth', UNIT_PLANE, base, [x, top - h / 2, z], [w, h, 1], color, ry);
}
