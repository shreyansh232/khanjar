// The merchants' inn west of the bazaar. Four ranges of cells round a court, a small dome over every cell (Mundy;
// Bernier), one tall gate that is shut at night, a well, and the beasts and bales of whoever came in today. It was laid
// out square once; since then ranges have been rebuilt a few paces out, shops have grown along the way to the gate and
// houses lean on its walls.
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { sack } from '../props';
import { createRng, range } from '../rand';
import { UNIT_CYLINDER, domeGeometry } from '../shapes';
import type { Beast } from './beasts';
import { STONE, type CityKit } from './cityKit';
import { gateLeaves, greatGate, type GateSpec } from './gateworks';
import { jars, mound, pile, spread, stain, tack } from './heaps';
import { archRow, floor } from './parts';
import { hearth, treeSeat } from './square';
import type { TreeSpec } from './trees';
import { OUTWARD, footprint, type House, type Side } from './types';
import { RANGE, RANGES, SARAI_PATHS } from './westside';
import { ruts, scatter, trodden, type Way } from './wear';
import { bullockCart, fence, fodder, haystack, openShed, trough, well } from './yard';

export const SARAI_TREES: readonly TreeSpec[] = [
  { species: 'neem', x: 74, z: 8, h: 10 }, { species: 'neem', x: 94, z: -14, h: 9 }, { species: 'neem', x: 95.5, z: 25, h: 8.5 }, { species: 'pipal', x: 39.5, z: 34, h: 9.5 },
];

const GATE: GateSpec = {
  id: 'sarai-gate', x: 48.5, z: 0, through: 'x', width: 12, depth: 6, height: 10.5,
  openings: [{ at: 0, half: 2.3, soffit: 6 }], kiosks: 2, domes: 'stone', climb: 'ew',
};
const WELL: Vec2 = [63, -4];

/** From the gate to the well, the stable and the cells. */
const FOOTWAYS: readonly Way[] = [[[52, 0], [58, -1.4]], [[52, 0], [54.6, 8], [54.4, 17]], [[67, 1], [70, 8], [71, 13]], [[52, -1], [54.8, -10], [56, -15.4]], [[66, -7.4], [71, -9.4]]];
/** In at the gate, past the well and out by the gap to the camels' yard. */
const CARTWAYS: readonly Way[] = [[[30, 0.4], [44.5, 0]], [[60.5, 2], [66, 3.4], [76, 1.6], [84, -2], [92, -2], [93.4, 3]], [[56, -2.8], [55.8, -7]]];

export function addSarai(kit: CityKit): void {
  greatGate(kit, GATE);
  gateLeaves(kit, GATE, false);
  for (const r of RANGES) cells(kit, r);
  floor(kit, [45, -2.3, 60, 2.3], 0.013, 'paving', '#cf9877');
  well(kit, WELL);
  treeSeat(kit, 74, 8);
  court(kit);
  stableYard(kit);
  unloaded(kit);
}

/** The court side of one range: an arch for each cell, a low walk before it, and its dome above. */
function cells(kit: CityKit, r: House): void {
  const side = r.own[0];
  const n = OUTWARD[side];
  const [x0, z0, x1, z1] = footprint(r);
  const along = n.z !== 0;
  const line = { n: z1, s: z0, w: x1, e: x0 }[side];
  const [from, to] = along ? [x0, x1] : [z0, z1];
  kit.handholds(r, side);
  archRow(kit, { side, line, from: from + 0.3, to: to - 0.3, y: 0.35, bay: 3, open: 1.7, spring: 1.15, color: STONE.red, trim: STONE.buff, cusped: true, shade: ['interior', 'door', 'interior', 'interior', 'door'] });
  walk(kit, side, line, from, to);
  const count = Math.floor((to - from) / 3);
  for (let i = 0; i < count; i++) {
    const u = from + ((to - from) / count) * (i + 0.5);
    const [x, z] = along ? [u, (z0 + z1) / 2] : [(x0 + x1) / 2, u];
    // Some have fallen in and are roofed flat, and there the household has its mats and jars.
    if ((i * 7 + r.id.length) % 5 !== 0 && !kit.taken([x - 1.05, z - 1.05, x + 1.05, z + 1.05], RANGE)) dome(kit, x, z);
  }
}

function walk(kit: CityKit, side: Side, line: number, from: number, to: number): void {
  const n = OUTWARD[side];
  const mid = line + (n.x + n.z) * 0.75;
  kit.solid(n.z !== 0 ? [from, 0, mid - 0.75, to, 0.35, mid + 0.75] : [mid - 0.75, 0, from, mid + 0.75, 0.35, to], 'brick', '#e8cdb8', { tag: 'walk', grime: 1 });
}

const DOME = domeGeometry(16);

function dome(kit: CityKit, x: number, z: number): void {
  kit.deco((batch) => {
    batch.add('plaster', UNIT_CYLINDER, place(x, RANGE, z, 0, 2.1, 0.3, 2.1), { color: colour('#dcc49c') });
    batch.add('plaster', DOME, place(x, RANGE + 0.3, z, 0, 0.95, 0.72, 0.95), { color: colour('#ead9b6') });
  });
  kit.collide(cs(x, RANGE, z, 1.5, 0.8, 1.5), 'terrace-dome');
}

/** What came in with today's caravans. */
function court(kit: CityKit): void {
  const rng = createRng(1631);
  bullockCart(kit, 57.5, -9, 'x', 1, 'sacks', true);
  bullockCart(kit, 70.5, -5.5, 'z', 1, 'empty');
  bullockCart(kit, 61, 9.5, 'x', -1, 'hay');
  openShed(kit, [66, 12.5, 77.5, 18, 2.5]);
  trough(kit, 71.5, -10.5, 'x', 4.2);
  const resting: readonly (readonly [Beast, number, number, number])[] = [
    ['camel', 73.4, -12.6, 0.2], ['camel', 77, -16.8, 5.4], ['camel', 69.4, -13.2, 0.7], ['horse', 68.4, 15.4, 3.1], ['horse', 71.4, 15.2, 3.2], ['horse', 74.6, 15.5, 3],
    ['camel', 92.4, -22, 1.6], ['camel', 93, -25, 1.5], ['zebu', 86.8, -13.6, 4.6], ['zebu', 93, 15.5, 2.2],
  ];
  for (const b of resting) kit.beast(...b);
  for (const [x, z] of [[68.5, 15], [74, 15.6], [76.5, -14], [70, -8.8]] as const) fodder(kit, x, z, rng);
  for (const [x, z, n] of [[53.6, 9, 9], [53.4, -8.5, 7], [66.5, -22, 8], [78, -20, 6], [81.4, 8.6, 7]] as const) bales(kit, x, z, n, rng);
}

/** Set down in the court for the night: tack beside the camels, a pedlar's cloth, water drawn, fodder in, beds put out. */
function unloaded(kit: CityKit): void {
  const rng = createRng(1656);
  tack(kit, 64.6, -12.6, rng);
  tack(kit, 70, -21.2, rng);
  spread(kit, 57.4, 13.2, 0.2, 'cotton', rng);
  spread(kit, 80, 16.4, 1.45, 'spice', rng);
  jars(kit, 67.7, -1.4, 4, 2, rng);
  // A camel's load, set down in the middle of the court where the drover could still get at it.
  pile(kit, { x: 79, z: 3.6, along: 'z', across: 3, rows: 2, thick: 0.46, long: 1.5, mat: 'sacking', hexes: ['#cbb184', '#b99a68', '#d6c39c'] }, rng);
  tack(kit, 80.9, 1.7, rng);
  mound(kit, 63.6, 16.4, 1.3, 0.95, 'thatch', '#a3a860', rng);
  pile(kit, { x: 73, z: -21, along: 'x', across: 4, rows: 2, thick: 0.46, long: 1.6, mat: 'sacking', hexes: ['#cbb184', '#b99a68', '#d6c39c'] }, rng);
  hearth(kit, 57, -16.7);
  stain(kit, 'ash', 57, -16.7, 1.3, rng);
  scatter(kit, 'churned', [66, -19, 79, -10], 8, 4.5, rng);
  scatter(kit, 'worn', [53, -18, 82, 18], 22, 6, rng);
  trodden(kit, [SARAI_PATHS[0], SARAI_PATHS[2], ...FOOTWAYS], rng);
  ruts(kit, CARTWAYS, rng);
  // The way the buckets are carried.
  for (let i = 0; i < 6; i++) scatter(kit, 'wet', [65.6 + i * 0.75, -8.2 - i * 0.3, 66.6 + i * 0.75, -7.2 - i * 0.3], 1, 1.3, rng);
}

/** Goods under a man's eye: roped bales in sacking, two high. */
function bales(kit: CityKit, x: number, z: number, count: number, rng: () => number): void {
  for (let i = 0; i < 2; i++) kit.solid(cs(x + (i - 0.5) * 1.15, 0, z, 1.1, 0.72, 0.8), 'sacking', ['#cbb184', '#b99a68'][i], { tag: 'bales' });
  kit.solid(cs(x + range(rng, -0.3, 0.3), 0.72, z, 1.1, 0.7, 0.75), 'sacking', '#d6c39c', { tag: 'bales' });
  kit.deco((batch) => { for (let i = 0; i < count - 3; i++) sack(batch, place(x, 0, z), range(rng, -1.4, 1.4), 0, range(rng, 0.7, 1.4), rng); });
}

/** Behind the inn, through the gap in its west side: where the camels stand. */
function stableYard(kit: CityKit): void {
  openShed(kit, [90.5, -27, 96, -17.5, 2.7]);
  fence(kit, [[86, -30.5], [97.5, -31.5]]);
  fence(kit, [[89.5, 24.5], [97.8, 28.5]]);
  haystack(kit, 91.5, 11, 1.9, 4);
  haystack(kit, 95, 6.5, 1.4, 3);
  trough(kit, 88.6, -12.5, 'z', 4);
  bullockCart(kit, 94.5, -6, 'z', 1, 'hay');
}
