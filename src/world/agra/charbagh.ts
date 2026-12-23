// The four-part garden of every noble house: raised walks of brick, narrow water between them, a pool or a pavilion
// where they cross, lawns inside kerbs with marigolds along the edge and roses in drifts, cypress down the walks.
import { cs } from '../fortKit';
import { createRng, pick, range } from '../rand';
import { STONE, type CityKit } from './cityKit';
import { floor } from './parts';
import type { TreeSpec } from './trees';
import type { Rect } from './types';

export interface Garden {
  /** The planted ground, and where its two waters cross. */
  readonly rect: Rect;
  readonly cx: number;
  readonly cz: number;
  /** Half the clear square kept at the crossing. */
  readonly heart: number;
  readonly seed: number;
}

const BED_TONES = ['#7f8a45', '#8a9150', '#74803f'];
const WALK = 1.7;
const CHANNEL = 0.8;
const OFF = WALK + CHANNEL;

function quarters({ rect: [x0, z0, x1, z1], cx, cz }: Garden): Rect[] {
  return [[x0, z0, cx - OFF, cz - OFF], [x0, cz + OFF, cx - OFF, z1], [cx + OFF, z0, x1, cz - OFF], [cx + OFF, cz + OFF, x1, z1]];
}

export function charbagh(kit: CityKit, g: Garden): void {
  const { rect: [x0, z0, x1, z1], cx, cz, heart } = g;
  const rng = createRng(g.seed);
  for (const q of quarters(g)) lawn(kit, q, pick(rng, BED_TONES));
  kit.pool([x0 - 1, cz - CHANNEL, x1, cz + CHANNEL], 0.05);
  kit.pool([cx - CHANNEL, z0, cx + CHANNEL, z1], 0.052);
  for (const s of [-1, 1]) {
    const [az, ax] = [cz, cx].map((c) => c + s * (CHANNEL + WALK / 2));
    for (const [a, b] of [[x0 - 1, cx - heart], [cx + heart, x1]]) kit.solid([a, 0, az - WALK / 2, b, 0.16, az + WALK / 2], 'brick', '#f0dccb', { tag: 'walk' });
    for (const [a, b] of [[z0, cz - heart], [cz + heart, z1]]) kit.solid([ax - WALK / 2, 0, a, ax + WALK / 2, 0.16, b], 'brick', '#f0dccb', { tag: 'walk' });
  }
}

/** A raised stone pool with a spout, for the crossing of the walks. */
export function crossingPool(kit: CityKit, cx: number, cz: number): void {
  kit.solid(cs(cx, 0, cz, 6.4, 0.36, 6.4), 'sandstone', STONE.red, { tag: 'pool' });
  kit.pool([cx - 2.7, cz - 2.7, cx + 2.7, cz + 2.7], 0.375);
  kit.solid(cs(cx, 0.36, cz, 0.8, 0.5, 0.8), 'marble', STONE.white, { tag: 'pool', round: true });
  kit.skin(cs(cx, 0.86, cz, 1.5, 0.1, 1.5), 'marble', STONE.white, { round: true });
}

function lawn(kit: CityKit, [x0, z0, x1, z1]: Rect, tone: string): void {
  floor(kit, [x0, z0, x1, z1], 0.02, 'turf', tone);
  for (const [bx0, bz0, bx1, bz1] of [[x0, z0, x1, z0 + 0.3], [x0, z1 - 0.3, x1, z1], [x0, z0, x0 + 0.3, z1], [x1 - 0.3, z0, x1, z1]]) kit.skin([bx0, 0, bz0, bx1, 0.14, bz1], 'sandstone', STONE.buff);
}

/** Cypress down the long walk, fruit trees in the quarters, flowers in their beds. */
export function gardenPlants(g: Garden): TreeSpec[] {
  const { rect: [, z0, , z1], cx, cz, heart } = g;
  const plants: TreeSpec[] = [];
  for (const s of [-1, 1]) for (const [a, b] of [[z0 + 2, cz - heart - 1.5], [cz + heart + 1.5, z1 - 2]]) {
    for (let z = a; z <= b; z += 4.2) plants.push({ species: 'cypress', x: cx + s * (OFF + 1.3), z, h: 6.4 });
  }
  for (const [qx0, qz0, qx1, qz1] of quarters(g)) {
    for (const u of [0.28, 0.72]) for (const v of [0.3, 0.74]) plants.push({ species: (u < 0.5) === (v < 0.5) ? 'mango' : 'fig', x: qx0 + (qx1 - qx0) * u, z: qz0 + (qz1 - qz0) * v, h: 5.4 });
  }
  return [...plants, ...quarters(g).flatMap(flowerBeds)];
}

/** Roses in drifts inside each quarter, marigolds thick along its kerbs. */
function flowerBeds([x0, z0, x1, z1]: Rect): TreeSpec[] {
  const rng = createRng(Math.round(x0 * 3 + z0));
  const border = (at: number, from: number, to: number, alongX: boolean): TreeSpec[] => Array.from({ length: Math.round((to - from) / 0.55) }, (_, i) => {
    const [u, v] = [from + (i + 0.5) * 0.55 + range(rng, -0.12, 0.12), at + range(rng, -0.16, 0.16)];
    return { species: 'marigold', x: alongX ? u : v, z: alongX ? v : u, h: range(rng, 0.38, 0.62) };
  });
  const drifts = Array.from({ length: 5 }, () => [range(rng, x0 + 2.5, x1 - 2.5), range(rng, z0 + 2.5, z1 - 2.5)] as const);
  const roses = drifts.flatMap(([x, z]) => Array.from({ length: 9 }, (): TreeSpec => ({ species: 'rose', x: x + range(rng, -1.7, 1.7), z: z + range(rng, -1.7, 1.7), h: range(rng, 0.7, 1.15) })));
  return [...border(z0 + 0.8, x0 + 0.6, x1 - 0.6, true), ...border(z1 - 0.8, x0 + 0.6, x1 - 0.6, true), ...border(x0 + 0.8, z0 + 1.2, z1 - 1.2, false), ...border(x1 - 0.8, z0 + 1.2, z1 - 1.2, false), ...roses];
}
