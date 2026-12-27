// Street clutter beyond the stalls: bullock carts, stacked goods against shop
// walls (with colliders), and washing lines strung across alleys and streets.
import { Box3, Color, CylinderGeometry, Matrix4, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { place, type Batcher } from './batch';
import { BUILDINGS } from './layout';
import { DYES, basket, crate, hangingCloth, piece, pot, sack } from './props';
import { createRng, pick, range, type Rng } from './rand';
import { UNIT_BOX } from './shapes';

const WHEEL = new CylinderGeometry(0.55, 0.55, 0.08, 16).rotateZ(Math.PI / 2);
const HUB = new CylinderGeometry(0.1, 0.1, 0.22, 8).rotateZ(Math.PI / 2);
const ROPE = new Color('#6b5a44');
const CART_WOOD = new Color('#a98a68');

/** Carts parked at the street edge: [x, z, yaw]. */
// The last by the gate of the qila: the porters load from it, and their sacks lie beside it (game/load.ts).
const CARTS: ReadonlyArray<[number, number, number]> = [[3.4, -37, 0.05], [-3.4, 37, -0.05], [29, -10, 0], [-61.2, 6, 0.04]];
/** Goods stacked against shop walls between stalls: [x, z]. */
const CLUTTER: ReadonlyArray<[number, number]> = [
  [-3.45, -36], [-3.45, -18], [-3.45, 22], [-3.45, 4.2], [3.45, -22], [3.45, 4.2], [3.45, 19], [3.45, 38.5],
];

export function addStreetLife(batch: Batcher, collision: CollisionWorld): void {
  const rng = createRng(1631);
  for (const [x, z, yaw] of CARTS) addCart(batch, collision, x, z, yaw, rng);
  for (const [x, z] of CLUTTER) addClutter(batch, collision, x, z, rng);
  addWashingLines(batch, rng);
}

function addCart(batch: Batcher, collision: CollisionWorld, x: number, z: number, yaw: number, rng: Rng): void {
  const base = place(x, 0, z, yaw);
  piece(batch, 'wood', UNIT_BOX, base, [0, 0.62, 0], [1.0, 0.08, 1.9], CART_WOOD, 0, true);
  for (const side of [-1, 1]) {
    piece(batch, 'wood', UNIT_BOX, base, [side * 0.48, 0.7, 0], [0.05, 0.3, 1.9], CART_WOOD, 0, true);
    piece(batch, 'wood', WHEEL, base, [side * 0.62, 0.55, -0.15], [1, 1, 1], new Color('#8a6a4a'));
    piece(batch, 'wood', HUB, base, [side * 0.62, 0.55, -0.15], [1, 1, 1], new Color('#5a4630'));
    // Shafts run forward to rest on the ground where the bullock would be yoked.
    const shaft = base.clone().multiply(place(side * 0.3, 0.32, 1.55).multiply(new Matrix4().makeRotationX(0.3)));
    piece(batch, 'wood', UNIT_BOX, shaft, [0, 0, 0], [0.07, 0.07, 1.4], CART_WOOD, 0, true);
  }
  for (let i = 0; i < 4; i++) sack(batch, base, range(rng, -0.25, 0.25), 0.66, -0.6 + i * 0.4, rng);
  // Carts sit nearly square to the street, so an axis-aligned box fits them.
  collision.add(new Box3(new Vector3(x - 0.75, 0, z - 1.5), new Vector3(x + 0.75, 1.1, z + 1.5)), false, 'cart');
}

/** A small pile of pots, crates and sacks against a wall; the collider wraps it. */
function addClutter(batch: Batcher, collision: CollisionWorld, x: number, z: number, rng: Rng): void {
  const side = Math.sign(x);
  const base = place(x, 0, z, -side * Math.PI / 2);
  crate(batch, base, -0.35, 0, -0.1, 0.55, rng);
  crate(batch, base, -0.3, 0.44, -0.12, 0.42, rng);
  pot(batch, base, 0.25, 0, -0.15, 0.55, rng);
  pot(batch, base, 0.5, 0, 0.12, 0.4, rng);
  sack(batch, base, 0.05, 0, 0.2, rng);
  basket(batch, base, -0.55, 0, 0.28, rng);
  const [minX, maxX] = side > 0 ? [2.95, 3.95] : [-3.95, -2.95];
  collision.add(new Box3(new Vector3(minX, 0, z - 0.85), new Vector3(maxX, 0.85, z + 0.85)), false, 'prop');
}

/** Lines across every 2 m alley, a few across the cross lane and the main street. */
function addWashingLines(batch: Batcher, rng: Rng): void {
  for (const b of BUILDINGS) {
    // Alley to the north of this building, if there is one.
    if (BUILDINGS.some((o) => o.x === b.x && Math.abs(o.z - o.d / 2 - (b.z + b.d / 2) - 2) < 0.01)) {
      const zMid = b.z + b.d / 2 + 1;
      for (let i = 0; i < 2; i++) {
        const x = b.x + range(rng, -b.w / 2 + 1, b.w / 2 - 1);
        washingLine(batch, new Vector3(x, 0, zMid - 1), new Vector3(x, 0, zMid + 1), range(rng, 4, 5.4), rng);
      }
    }
  }
  for (const z of [-31.5, -10, 30.5]) {
    washingLine(batch, new Vector3(-4, 0, z), new Vector3(4, 0, z + range(rng, -1, 1)), range(rng, 5.4, 5.9), rng);
  }
  for (const x of [-12.5, 11, 25]) {
    washingLine(batch, new Vector3(x, 0, -3), new Vector3(x + range(rng, -1, 1), 0, 3), range(rng, 4.8, 5.4), rng);
  }
}

function washingLine(batch: Batcher, a: Vector3, b: Vector3, height: number, rng: Rng): void {
  const span = a.distanceTo(b);
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const mid = a.clone().lerp(b, 0.5);
  const sag = 0.25;
  const line = place(mid.x, height, mid.z, yaw);
  piece(batch, 'plain', UNIT_BOX, line, [0, -sag / 2, 0], [0.015, 0.015, span], ROPE);
  const count = Math.max(1, Math.floor(span / 1.4));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count - 0.5;
    const w = range(rng, 0.45, 0.75);
    const colour = pick(rng, DYES).clone().lerp(new Color('#f2e8d8'), range(rng, 0, 0.5));
    hangingCloth(batch, line, 0, -sag / 2, t * span, w, range(rng, 0.6, 1.0), Math.PI / 2, colour);
  }
}
