// Market stalls along the main street: timber frame, counter, dyed cloth awning
// and a trade per stall (spices, pottery, cloth, carpets, brass). Each gets a
// non-climbable collider that matches its frame.
import { Box3, Color, Matrix4, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { place, type Batcher } from './batch';
import { STALLS } from './layout';
import {
  DYES, basket, brassPot, hangingCarpet, piece, pot, rolledCarpet, sack, spiceHeap,
} from './props';
import { createRng, pick, range, type Rng } from './rand';
import { UNIT_BOX, UNIT_PLANE } from './shapes';

/** Stall footprint across the street: from x = ±2.9 (clear of guards at ±2.5) to the wall at ±3.95. */
const INNER_X = 2.9;
const OUTER_X = 3.95;
const HALF_WIDTH = 1.2;
const DEPTH = OUTER_X - INNER_X;
const FRAME_HEIGHT = 2.3;
/**
 * The awning: how far it reaches out over the street and past the frame's sides; how high its cloth is at the lip by the
 * street and at the back; what it is solid from; and by how much what is solid of it steps up under the cloth, m.
 */
const AWNING = { reach: 0.6, side: 0.15, under: 2.06, lip: 2.2, back: 2.44, step: 0.048 } as const;
/** The cloth's two edges, in the stall's own frame (+Z to the street). */
const LIP_Z = DEPTH / 2 + AWNING.reach;
const BACK_Z = -DEPTH / 2;
const PITCH = (AWNING.back - AWNING.lip) / (LIP_Z - BACK_Z);
const clothAt = (z: number): number => AWNING.lip + (LIP_Z - z) * PITCH;
const COUNTER = 0.85;
const TIMBER = new Color('#9a7656');
const BRASS_TINT = new Color(1, 1, 1);

type Trade = (batch: Batcher, base: Matrix4, rng: Rng) => void;
const TRADES: Trade[] = [spiceTrade, potteryTrade, clothTrade, carpetTrade, brassTrade];

export function addStalls(batch: Batcher, collision: CollisionWorld): void {
  STALLS.forEach(([x, z], i) => {
    const side = Math.sign(x);
    const rng = createRng(500 + i);
    // Local frame: origin at footprint centre, +Z toward the street centre.
    const base = place(side * (INNER_X + DEPTH / 2), 0, z, -side * Math.PI / 2);
    addFrame(batch, base, rng);
    TRADES[i % TRADES.length](batch, base, rng);
    const [minX, maxX] = side > 0 ? [INNER_X, OUTER_X] : [-OUTER_X, -INNER_X];
    collision.add(new Box3(new Vector3(minX, 0, z - HALF_WIDTH), new Vector3(maxX, FRAME_HEIGHT, z + HALF_WIDTH)), false, 'stall');
    addAwningSteps(collision, side, z);
  });
}

/**
 * What is solid of the awning: from the lip by the street to the back, and on it a low step for every rise of the cloth, each
 * beginning where the cloth is half a step under it, so that a sole is never further from the cloth than that.
 */
function addAwningSteps(collision: CollisionWorld, side: number, z: number): void {
  const { lip, back, step, under } = AWNING;
  const half = HALF_WIDTH + AWNING.side;
  const steps = Math.round((back - lip) / step);
  for (let i = 0; i <= steps; i++) {
    const top = lip + i * step;
    const from = i === 0 ? LIP_Z : LIP_Z - (top - step / 2 - lip) / PITCH;
    const [a, b] = [side * (INNER_X + DEPTH / 2 - from), side * OUTER_X];
    collision.add(new Box3(new Vector3(Math.min(a, b), under, z - half), new Vector3(Math.max(a, b), top, z + half)), false, 'stall');
  }
}

function addFrame(batch: Batcher, base: Matrix4, rng: Rng): void {
  const front = DEPTH / 2 - 0.05;
  // The posts end just under the cloth.
  for (const x of [-HALF_WIDTH + 0.05, HALF_WIDTH - 0.05]) {
    for (const z of [front, -front]) piece(batch, 'wood', UNIT_BOX, base, [x, 0, z], [0.09, clothAt(z) - 0.01, 0.09], TIMBER, 0, true);
  }
  const counterDepth = DEPTH - 0.25;
  piece(batch, 'wood', UNIT_BOX, base, [0, 0, 0.05], [HALF_WIDTH * 2 - 0.2, COUNTER, counterDepth], new Color('#b08a66'), 0, true);
  // Dyed cloth draped down the counter's street-facing side.
  const drapeZ = 0.05 + counterDepth / 2 + 0.01;
  piece(batch, 'cloth', UNIT_PLANE, base, [0, COUNTER / 2 + 0.05, drapeZ], [HALF_WIDTH * 2 - 0.15, COUNTER - 0.1, 1], pick(rng, DYES));
  addAwning(batch, base, rng);
}

/** Sloping cloth awning that reaches out over the street edge, above head height. */
function addAwning(batch: Batcher, base: Matrix4, rng: Rng): void {
  const colour = pick(rng, DYES);
  const stripe = pick(rng, DYES);
  const { reach, lip, back } = AWNING;
  const length = Math.hypot(LIP_Z - BACK_Z, back - lip);
  // Lay the +Z-facing plane flat, then tip it so the street edge sits lower.
  const tilt = new Matrix4().makeRotationX(-Math.PI / 2 + Math.atan(PITCH)).setPosition(0, (lip + back) / 2, (LIP_Z + BACK_Z) / 2);
  const cloth = base.clone().multiply(tilt);
  piece(batch, 'cloth', UNIT_PLANE, cloth, [0, 0, 0], [(HALF_WIDTH + AWNING.side) * 2, length, 1], colour, 0);
  for (const x of [-0.6, 0, 0.6]) {
    piece(batch, 'cloth', UNIT_PLANE, cloth, [x, 0, 0.004], [0.14, length, 1], stripe, 0);
  }
  // Valance along the front edge, kept above head height for passing crowds.
  piece(batch, 'cloth', UNIT_PLANE, base, [0, 2.08, DEPTH / 2 + reach], [(HALF_WIDTH + AWNING.side) * 2, 0.2, 1], stripe);
  piece(batch, 'wood', UNIT_BOX, base, [0, 2.15, DEPTH / 2 + reach], [(HALF_WIDTH + AWNING.side) * 2, 0.05, 0.05], TIMBER);
}

function spiceTrade(batch: Batcher, base: Matrix4, rng: Rng): void {
  for (let x = -0.85; x <= 0.86; x += 0.42) spiceHeap(batch, base, x, COUNTER, 0.15, rng);
  for (const x of [-0.7, 0.7]) sack(batch, base, x, 0, 0.45, rng);
}

function potteryTrade(batch: Batcher, base: Matrix4, rng: Rng): void {
  for (let x = -0.9; x <= 0.91; x += 0.3) pot(batch, base, x, COUNTER, range(rng, -0.1, 0.25), range(rng, 0.25, 0.4), rng);
  for (let x = -0.9; x <= 0.91; x += 0.45) pot(batch, base, x, 0, 0.42, range(rng, 0.45, 0.6), rng);
}

function clothTrade(batch: Batcher, base: Matrix4, rng: Rng): void {
  for (let x = -0.9; x <= 0.91; x += 0.2) {
    const h = range(rng, 0.1, 0.35);
    piece(batch, 'cloth', UNIT_BOX, base, [x, COUNTER, 0.1], [0.17, h, 0.45], pick(rng, DYES), range(rng, -0.1, 0.1));
  }
  for (let i = 0; i < 4; i++) {
    piece(batch, 'cloth', UNIT_PLANE, base, [-0.9 + i * 0.6, 1.25, -DEPTH / 2 + 0.08], [0.5, 1.1, 1], pick(rng, DYES));
  }
}

function carpetTrade(batch: Batcher, base: Matrix4, rng: Rng): void {
  for (let i = 0; i < 4; i++) rolledCarpet(batch, base, 0, COUNTER + i * 0.2, -0.15 + (i % 2) * 0.25, 1.9, rng);
  hangingCarpet(batch, base, 0, 1.0, -DEPTH / 2 + 0.1, 2.1, 1.35, 0, rng);
}

function brassTrade(batch: Batcher, base: Matrix4, rng: Rng): void {
  for (let x = -0.85; x <= 0.86; x += 0.34) {
    piece(batch, 'brass', UNIT_BOX, base, [x, COUNTER, 0.1], [0.22, 0.03, 0.22], BRASS_TINT, rng());
    brassPot(batch, base, x, COUNTER + 0.03, 0.1, range(rng, 0.18, 0.3), rng);
  }
  for (const x of [-0.6, 0.6]) basket(batch, base, x, 0, 0.42, rng);
}
