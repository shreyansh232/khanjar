// The floor of a roof terrace, which was seldom one flat sheet: a part raised a step for sleeping in the breeze, and low
// walls between one family's share and the next. A step is walked up; behind a wall a crouching man is out of sight.
import { cs } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import { pick, range, type Rng } from '../rand';
import { STONE, type CityKit } from './cityKit';
import type { House } from './types';

/** Smaller terraces than this (m²) stay in one piece. */
const LEAST = 62;
const WALL = { h: 0.95, t: 0.24, gap: 1.7 } as const;
/** Low enough to walk up. */
const STEP = 0.4;
/** Left clear along the edge of the roof for whoever climbs or jumps over it. */
const EDGE = 1.3;

/** Divides the terrace of `h`, keeping `clear` metres round `busy`, where something already stands. */
export function divideTerrace(kit: CityKit, h: House, busy: { x: number; z: number }, clear: number, rng: Rng): void {
  if (h.w * h.d < LEAST) return;
  const alongX = h.w >= h.d;
  const [long, across] = alongX ? [h.w, h.d] : [h.d, h.w];
  /** A box `u` along the roof and `v` across it from its middle. */
  const at = (u: number, v: number, lu: number, lv: number, height: number): BoxSpec =>
    alongX ? cs(h.x + u, h.h, h.z + v, lu, height, lv) : cs(h.x + v, h.h, h.z + u, lv, height, lu);
  const [bu, bv] = alongX ? [busy.x - h.x, busy.z - h.z] : [busy.z - h.z, busy.x - h.x];
  const tone = pick(rng, ['#e6d4b0', '#dcc09a', '#d9b48c']);
  // Away from whatever stands in the corner, on the other half of the roof.
  const side = bu > 0 ? -1 : 1;
  const wallAt = side * range(rng, 0.04, 0.16) * long;
  if (Math.abs(wallAt - bu) > clear) divider(at, wallAt, across, bv, tone, kit, rng);
  if (rng() < 0.6) {
    const length = Math.min(3.8, long / 2 - EDGE - Math.abs(wallAt) - 0.5);
    if (length > 2) {
      const u = side * (long / 2 - EDGE - length / 2);
      const deep = Math.min(4.2, across - EDGE * 2);
      kit.solid(at(u, 0, length, deep, STEP), 'plaster', tone, { tag: 'terrace-step', grime: 0.4 });
      const [x0, , z0, x1, top, z1] = at(u, 0, length + 0.08, deep + 0.08, STEP);
      kit.skin([x0, top - 0.07, z0, x1, top + 0.005, z1], 'sandstone', STONE.buff);
    }
  }
}

/** A low wall right across the roof, with a way through on the side farther from `bv`. */
function divider(
  at: (u: number, v: number, lu: number, lv: number, height: number) => BoxSpec, u: number, across: number, bv: number, tone: string, kit: CityKit, rng: Rng,
): void {
  const inner = across - EDGE * 2;
  const gapAt = (bv > 0 ? -1 : 1) * inner * range(rng, 0.1, 0.3);
  const parts = [[-inner / 2, gapAt - WALL.gap / 2], [gapAt + WALL.gap / 2, inner / 2]] as const;
  for (const [from, to] of parts) {
    if (to - from < 0.6) continue;
    kit.solid(at(u, (from + to) / 2, WALL.t, to - from, WALL.h), 'plaster', tone, { tag: 'terrace-wall', grime: 0.5 });
    const coping = at(u, (from + to) / 2, WALL.t + 0.1, to - from + 0.06, WALL.h);
    kit.skin([coping[0], coping[4] - 0.08, coping[2], coping[3], coping[4] + 0.01, coping[5]], 'sandstone', STONE.buff);
  }
}
