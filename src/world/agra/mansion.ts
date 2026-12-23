// The prince's mansion beside the fort, on the plan every riverside noble followed (Koch and Losty): a walled
// four-part garden behind, and toward the water a red arcaded embankment between two eight-sided domed towers, with an
// open pavilion on the terrace and steps down to the river. Guards keep it, so its ways in are gate, wall and water.
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import { createRng, pick, range } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER, archHeight } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { OCTAGON, cuspedScreen } from './forms';
import { gateLeaves, greatGate, octTower, type GateSpec } from './gateworks';
import { archRow, floor, steps } from './parts';
import { MANSION, MANSION_AXIS as AXIS, RIVER_TERRACE as TERRACE } from './sites';
import type { TreeSpec } from './trees';
import type { Side } from './types';
import type { Rect } from './types';

const [E, S, W, N] = MANSION;
const WALL = { h: 5.6, t: 1.4 } as const;
/** West edge of the river terrace, where the garden begins. */
const TERRACE_WEST = E + 17;
const TAG = 'mansion';

const GATE: GateSpec = {
  id: 'mansion-gate', x: W - 2.5, z: AXIS, through: 'x', width: 13, depth: 6, height: 10.5,
  openings: [{ at: 0, half: 1.8, soffit: 5.2 }], kiosks: 3, domes: 'marble', climb: 'w',
};

/** Guard rounds, for the garrison to post. */
export const MANSION_ROUNDS = [
  { points: [[W - 8, AXIS - 6], [W - 8, S + 6], [TERRACE_WEST + 4, S + 6], [TERRACE_WEST + 4, AXIS - 6]], level: 0 },
  { points: [[W - 8, AXIS + 6], [W - 8, N - 6], [TERRACE_WEST + 4, N - 6], [TERRACE_WEST + 4, AXIS + 6]], level: 0 },
  { points: [[E + 2.4, S + 8], [E + 2.4, N - 12]], level: TERRACE },
  { points: [[W + 2.5, AXIS - 3.2], [W + 2.5, AXIS + 3.2]], level: 0 },
] as const;

export function addMansion(kit: CityKit): void {
  walls(kit);
  greatGate(kit, GATE);
  gateLeaves(kit, GATE, false);
  terrace(kit);
  pavilion(kit);
  garden(kit);
}

/** Garden walls: panelled plaster inside, stone outside, wide enough on top to walk. */
function walls(kit: CityKit): void {
  const { h, t } = WALL;
  const runs: [string, BoxSpec, Side, Side][] = [
    ['mn-south', [TERRACE_WEST, 0, S, W, h, S + t], 's', 'n'],
    ['mn-north', [TERRACE_WEST, 0, N - t, W, h, N], 'n', 's'],
    ['mn-west-s', [W - t, 0, S + t, W, h, AXIS - 6.5], 'w', 'e'],
    ['mn-west-n', [W - t, 0, AXIS + 6.5, W, h, N - t], 'w', 'e'],
  ];
  for (const [id, box, out, inside] of runs) {
    kit.climbable(id, box, 'sandstone', STONE.red, out + inside);
    const along = out === 's' || out === 'n';
    const [from, to] = along ? [box[0] + 2, box[3] - 3] : [box[2] + 1.5, box[5] - 1.5];
    const lineOf = (side: Side): number => ({ s: box[2], n: box[5], w: box[3], e: box[0] })[side];
    const panel = { y: 0.7, bay: 3.4, open: 1.7, spring: 1.1, color: STONE.red, trim: STONE.buff, shade: 'dark', depth: 0.14 } as const;
    archRow(kit, { ...panel, side: out, line: lineOf(out), from, to });
    archRow(kit, { ...panel, side: inside, line: lineOf(inside), from, to });
    const [cx, cz] = [(box[0] + box[3]) / 2, (box[2] + box[5]) / 2];
    kit.skin(along ? cs(cx, h, cz, box[3] - box[0], 0.12, t + 0.3) : cs(cx, h, cz, t + 0.3, 0.12, box[5] - box[2]), 'sandstone', STONE.buff);
  }
  octTower(kit, 'mn-tower-sw', W - 0.7, S + 0.7, 2.4, 8.6, STONE.red);
  octTower(kit, 'mn-tower-nw', W - 0.7, N - 0.7, 2.4, 8.6, STONE.red);
}

/** The embankment: arcaded over the water, paved on top, towers at its ends, stairs to garden and river. */
function terrace(kit: CityKit): void {
  kit.mass([E, 0, S, TERRACE_WEST, TERRACE, N], 'sandstone', STONE.red, TAG);
  floor(kit, [E, S, TERRACE_WEST, N], TERRACE + 0.012, 'paving', '#dba683');
  kit.skin([E - 0.2, TERRACE - 0.25, S, E, TERRACE + 0.02, N], 'sandstone', STONE.buff);
  archRow(kit, { side: 'e', line: E, from: S + 5, to: N - 12, y: 0.5, bay: 3.8, open: 2.2, spring: 1.2, color: STONE.red, trim: STONE.buff, shade: 'dark', depth: 0.3 });
  for (const [id, z] of [['mn-river-s', S + 1.6], ['mn-river-n', N - 1.6]] as const) octTower(kit, id, E + 1.2, z, 3.3, 12, STONE.red);
  // Pierced stone rail along the brink, open where the river steps begin.
  for (const [a, b] of [[S + 5, AXIS + 11], [AXIS + 17, N - 5]]) {
    kit.solid([E + 0.05, TERRACE, a, E + 0.25, TERRACE + 0.7, b], 'jali', '#ecdcbf', { tag: 'rail' });
    kit.skin([E, TERRACE + 0.7, a, E + 0.3, TERRACE + 0.8, b], 'marble', STONE.white);
  }
  steps(kit, { up: 'e', rect: [TERRACE_WEST, AXIS - 4, TERRACE_WEST + 5.6, AXIS + 4], y0: 0, y1: TERRACE });
  steps(kit, { up: 'w', rect: [E - 7.6, AXIS + 11, E, AXIS + 17], y0: 0, y1: TERRACE });
  // The garden side of the terrace, where water ran down over lamps set in niches.
  archRow(kit, { side: 'w', line: TERRACE_WEST, from: S + 2, to: AXIS - 4.5, y: 0.6, bay: 2.2, open: 1, spring: 0.9, color: STONE.red, trim: STONE.cream, shade: 'dark', depth: 0.12 });
  archRow(kit, { side: 'w', line: TERRACE_WEST, from: AXIS + 4.5, to: N - 2, y: 0.6, bay: 2.2, open: 1, spring: 0.9, color: STONE.red, trim: STONE.cream, shade: 'dark', depth: 0.12 });
}

/** White twelve-doored pavilion: piers and cusped arches on all sides, open to the river wind, a roof to stand on. */
function pavilion(kit: CityKit): void {
  const [x0, x1, z0, z1] = [E + 5, E + 13, AXIS - 13, AXIS + 9];
  const [top, beam] = [TERRACE + 4.1, TERRACE + 5];
  const PIER = 0.62;
  kit.solid([x0 - 0.8, TERRACE, z0 - 0.8, x1 + 0.8, TERRACE + 0.3, z1 + 0.8], 'marble', STONE.white, { tag: TAG });
  const bays = (from: number, to: number, n: number, draw: (u: number, opening: number) => void, pier: (u: number) => void): void => {
    const pitch = (to - from) / n;
    for (let i = 0; i <= n; i++) pier(from + pitch * i);
    for (let i = 0; i < n; i++) draw(from + pitch * (i + 0.5), pitch - PIER);
  };
  const shaft = (x: number, z: number): void => {
    kit.solid(cs(x, TERRACE + 0.3, z, PIER, top - TERRACE - 0.3, PIER), 'marble', STONE.white, { tag: TAG });
    kit.skin(cs(x, TERRACE + 0.3, z, PIER + 0.2, 0.35, PIER + 0.2), 'marble', STONE.cream);
    kit.skin(cs(x, top - 0.4, z, PIER + 0.18, 0.28, PIER + 0.18), 'marble', STONE.cream);
  };
  const screen = (x: number, z: number, turn: number, w: number): void => kit.deco((batch) => {
    const spring = top - TERRACE - 0.4 - archHeight(w - 0.1, 0);
    const arch = cuspedScreen(w - 0.1, spring, 0.08, 0.26);
    for (const t of [turn, turn + Math.PI]) {
      const at = place(x, TERRACE + 0.3, z, t).multiply(place(0, 0, 0));
      batch.add('marble', arch.frame, at, { color: colour(STONE.white) });
      batch.add('plain', arch.line, at, { color: colour('#b8863a') });
    }
  });
  for (const x of [x0, x1]) bays(z0, z1, 7, (z, w) => screen(x, z, Math.PI / 2, w), (z) => shaft(x, z));
  for (const z of [z0, z1]) bays(x0, x1, 3, (x, w) => screen(x, z, 0, w), (x) => { if (x > x0 + 0.1 && x < x1 - 0.1) shaft(x, z); });
  kit.mass([x0 - 0.35, top, z0 - 0.35, x1 + 0.35, beam, z1 + 0.35], 'marble', STONE.white, 'mn-pavilion');
  kit.skin([x0 - 1.5, top + 0.35, z0 - 1.5, x1 + 1.5, top + 0.47, z1 + 1.5], 'marble', STONE.cream);
  for (const x of [x0 + 0.9, x1 - 0.9]) for (const z of [z0 + 0.9, z1 - 0.9]) octKiosk(kit, x, beam, z);
  // A carpet, bolsters and a low table: the prince's evening place.
  kit.skin([x0 + 1.6, TERRACE + 0.3, AXIS - 5, x1 - 1.6, TERRACE + 0.32, AXIS + 1], 'carpet', '#e0cfc8');
  kit.solid(cs(x0 + 3, TERRACE + 0.3, AXIS - 2, 1.4, 0.3, 3), 'cloth', '#7c2436', { tag: TAG });
  for (const z of [AXIS - 3.2, AXIS - 0.8]) kit.skin(cs(x0 + 2.5, TERRACE + 0.6, z, 0.34, 0.34, 0.9), 'cloth', '#c79a3e');
  // A ladder of stone brackets at the south end is the way up to the roof.
  steps(kit, { up: 'n', rect: [x1 + 1, z0 - 6.4, x1 + 2.4, z0 + 1], y0: TERRACE, y1: beam });
  kit.solid([x1 + 0.3, beam - 0.25, z0 - 0.4, x1 + 2.4, beam, z0 + 2.6], 'sandstone', '#c98a68', { tag: 'steps' });
}

function octKiosk(kit: CityKit, x: number, y: number, z: number): void {
  kit.deco((batch) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      batch.add('marble', UNIT_BOX, place(x + Math.sin(a) * 0.72, y, z + Math.cos(a) * 0.72, a, 0.12, 1.5, 0.12), { color: colour(STONE.white) });
    }
    batch.add('marble', OCTAGON, place(x, y + 1.5, z, 0, 2.2, 0.12, 2.2), { color: colour(STONE.cream) });
    batch.add('marble', UNIT_CYLINDER, place(x, y + 1.62, z, 0, 1.6, 0.3, 1.6), { color: colour(STONE.white) });
  });
  kit.collide(cs(x, y, z, 1.3, 1.6, 1.3), TAG);
}

const BED_TONES = ['#7f8a45', '#8a9150', '#74803f'];

const WALK = 1.7;
const CHANNEL = 0.8;

/** The four planted quarters. */
function quarters(): Rect[] {
  const [x0, x1, z0, z1] = [TERRACE_WEST + 6, W - 6.5, S + 3, N - 3];
  const cx = (x0 + x1) / 2;
  const off = WALK + CHANNEL;
  return [[x0, z0, cx - off, AXIS - off], [x0, AXIS + off, cx - off, z1], [cx + off, z0, x1, AXIS - off], [cx + off, AXIS + off, x1, z1]];
}

/** Four-part garden: raised walks of brick and stone, narrow channels between them, a pool where they cross. */
function garden(kit: CityKit): void {
  const [x0, x1, z0, z1] = [TERRACE_WEST + 6, W - 6.5, S + 3, N - 3];
  const cx = (x0 + x1) / 2;
  const [walk, water] = [WALK, CHANNEL];
  const rng = createRng(1640);
  for (const q of quarters()) quarter(kit, q, rng);
  kit.pool([x0 - 1, AXIS - water, x1, AXIS + water], 0.05);
  kit.pool([cx - water, z0, cx + water, z1], 0.052);
  for (const s of [-1, 1]) {
    const at = (c: number): [number, number] => [c + s * (water + walk / 2), walk];
    const [az, aw] = at(AXIS);
    const [ax] = at(cx);
    for (const [a, b] of [[x0 - 1, cx - 3.2], [cx + 3.2, x1]]) kit.solid([a, 0, az - aw / 2, b, 0.16, az + aw / 2], 'brick', '#f0dccb', { tag: 'walk' });
    for (const [a, b] of [[z0, AXIS - 3.2], [AXIS + 3.2, z1]]) kit.solid([ax - aw / 2, 0, a, ax + aw / 2, 0.16, b], 'brick', '#f0dccb', { tag: 'walk' });
  }
  kit.solid(cs(cx, 0, AXIS, 6.4, 0.36, 6.4), 'sandstone', STONE.red, { tag: 'pool' });
  kit.pool([cx - 2.7, AXIS - 2.7, cx + 2.7, AXIS + 2.7], 0.375);
  kit.solid(cs(cx, 0.36, AXIS, 0.8, 0.5, 0.8), 'marble', STONE.white, { tag: 'pool', round: true });
  kit.skin(cs(cx, 0.86, AXIS, 1.5, 0.1, 1.5), 'marble', STONE.white, { round: true });
}

function quarter(kit: CityKit, [x0, z0, x1, z1]: Rect, rng: () => number): void {
  floor(kit, [x0, z0, x1, z1], 0.02, 'turf', pick(rng, BED_TONES));
  for (const [bx0, bz0, bx1, bz1] of [[x0, z0, x1, z0 + 0.3], [x0, z1 - 0.3, x1, z1], [x0, z0, x0 + 0.3, z1], [x1 - 0.3, z0, x1, z1]]) kit.skin([bx0, 0, bz0, bx1, 0.14, bz1], 'sandstone', STONE.buff);
}

/** Cypress along the walks, orange and mango in the quarters. */
export function mansionTrees(): TreeSpec[] {
  const [x0, x1] = [TERRACE_WEST + 6, W - 6.5];
  const cx = (x0 + x1) / 2;
  const trees: TreeSpec[] = [];
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    trees.push({ species: 'cypress', x: cx + s * 4.1, z: S + 6 + i * 4.2, h: 6.4 }, { species: 'cypress', x: cx + s * 4.1, z: N - 6 - i * 4.2, h: 6.4 });
  }
  for (const x of [x0 + 5, x0 + 11, x1 - 11, x1 - 5]) for (const z of [S + 9, S + 17, N - 9, N - 17]) trees.push({ species: 'neem', x, z, h: 5.4 });
  return [...trees, ...quarters().flatMap(flowerBeds)];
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
