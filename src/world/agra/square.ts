// Tripolia Square: open ground between the fort and the mosque, entered under a three-arched gate, with arcaded shops
// down its sides and the evening market on it: cooks, dyers, a storyteller's platform, a water stall under a neem.
import { colour, cs } from '../fortKit';
import { place } from '../batch';
import { DYES, basket, brassPot, piece, pot, sack, spiceHeap } from '../props';
import { createRng, hashSeed, pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER, merlonGeometry } from '../shapes';
import { STONE, type CityKit } from './cityKit';
import { gateLeaves, greatGate, type GateSpec } from './gateworks';
import { archRow, floor, marketShade } from './parts';
import { SQUARE, TRIPOLIA } from './sites';
import type { TreeSpec } from './trees';
import { roofKiosk } from './toppings';
import type { Rect, Side } from './types';
import { bullockCart, fodder } from './yard';

const W = SQUARE[2];

const GATE: GateSpec = {
  id: 'tripolia', x: (TRIPOLIA[0] + TRIPOLIA[2]) / 2, z: (TRIPOLIA[1] + TRIPOLIA[3]) / 2, through: 'z',
  width: TRIPOLIA[2] - TRIPOLIA[0], depth: 5, height: 11,
  openings: [{ at: 0, half: 3, soffit: 7.4 }, { at: -8.6, half: 2, soffit: 5.6 }, { at: 8.6, half: 2, soffit: 5.6 }],
  kiosks: 5, domes: 'marble', climb: 'ns',
};

/** Single-storey ranges of shops, flat-roofed: a way round the square above the crowd. */
const ARCADES: readonly { id: string; rect: Rect; front: 'n' | 's' | 'e' | 'w' }[] = [
  { id: 'sq-south', rect: [-116, 42, -88, 47], front: 'n' },
  { id: 'sq-east-n', rect: [-118, 84, -112, 102], front: 'w' },
  { id: 'sq-east-s', rect: [-118, 48.5, -112, 66], front: 'w' },
];
const SHOP_ROOF = 5.5;
const MERLON = merlonGeometry().translate(0, 0, -0.5);

/** Where goods are sold off the ground: [x, z, wide, deep]. */
const PITCHES: readonly (readonly [number, number, number, number])[] = [
  [-70, 57, 3.4, 2.6], [-70, 62.5, 3.2, 2.8], [-70.5, 68, 3.6, 2.6], [-77, 59.5, 3, 2.6], [-77.4, 65, 3.4, 2.8],
  [-98, 58, 3.4, 2.8], [-98.4, 64, 3.2, 2.6], [-104.5, 60.5, 3.4, 2.8], [-104, 107, 3.4, 2.8], [-97.5, 109, 3.2, 2.6], [-90.5, 107.5, 3.4, 2.6], [-72, 109, 3.4, 2.8],
  // Down the middle, either side of the way to the mosque steps, and along the arcades.
  [-98, 80.4, 3.4, 2.8], [-104.4, 79.8, 3, 2.6], [-83.6, 80.6, 3.4, 2.6], [-77.6, 98.6, 3, 2.6], [-108.6, 98.2, 2.8, 3], [-83.4, 109.4, 3.2, 2.6], [-92.4, 57.4, 3, 2.6],
];

export const SQUARE_TREES: readonly TreeSpec[] = [
  { species: 'neem', x: -88, z: 74, h: 10.5 }, { species: 'neem', x: -104, z: 92, h: 9.5 }, { species: 'neem', x: -72, z: 101, h: 10 }, { species: 'pipal', x: -64, z: 113.5, h: 9 },
];

export function addSquare(kit: CityKit): void {
  greatGate(kit, GATE);
  gateLeaves(kit, GATE, false);
  for (const a of ARCADES) shopRange(kit, a.id, a.rect, a.front);
  floor(kit, [-77.2, 42, -70.8, 86.8], 0.013, 'paving', '#cf9877');
  floor(kit, [-112, 86.8, W - 2, 93.2], 0.014, 'paving', '#cf9877');
  const rng = createRng(1648);
  PITCHES.forEach(([x, z, w, d], i) => pitch(kit, x, z, w, d, i, rng));
  for (const t of SQUARE_TREES) treeSeat(kit, t.x, t.z);
  storyteller(kit, -86, 97);
  waterStall(kit, -88, 74);
  carriers(kit);
}

/** Those who brought the market here: carts standing empty, their bullocks eating, a camel being unloaded. */
function carriers(kit: CityKit): void {
  bullockCart(kit, -106.4, 71.6, 'z', 1, 'empty');
  bullockCart(kit, -108.8, 106.6, 'z', -1, 'sacks', true);
  bullockCart(kit, -67.6, 106.6, 'x', 1, 'hay');
  kit.beast('zebu', -103.2, 73.4, 1.2);
  kit.beast('camel', -77.8, 106.8, 0.1);
  kit.beast('camel', -100.8, 101.6, 2.6);
  kit.beast('horse', -66.4, 51.4, 0.2);
  const rng = createRng(1649);
  for (const [x, z] of [[-101.4, 74.2], [-100, 103.4], [-66, 53.6]] as const) fodder(kit, x, z, rng);
}

/** A row of open-fronted shops: flat stone roof to walk on, handholds up the front, goods on the threshold. */
function shopRange(kit: CityKit, id: string, [x0, z0, x1, z1]: Rect, front: 'n' | 's' | 'e' | 'w', h = SHOP_ROOF, color: string = STONE.red): void {
  kit.climbable(id, [x0, 0, z0, x1, h, z1], 'sandstone', color, front);
  const along = front === 'n' || front === 's';
  const line = { n: z1, s: z0, w: x1, e: x0 }[front];
  archRow(kit, { side: front, line, from: (along ? x0 : z0) + 0.4, to: (along ? x1 : z1) - 0.4, y: 0.35, bay: 2.8, open: 2, spring: 1.35, color, trim: STONE.buff });
  kit.skin([x0 - 0.1, h, z0 - 0.1, x1 + 0.1, h + 0.14, z1 + 0.1], 'plaster', '#d8bb90');
  rangeRoof(kit, [x0, z0, x1, z1], h, front);
  const n = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[front];
  const [mx, mz] = along ? [(x0 + x1) / 2, line + n[1] * 0.45] : [line + n[0] * 0.45, (z0 + z1) / 2];
  kit.solid(along ? cs(mx, 0, mz, x1 - x0, 0.35, 0.9) : cs(mx, 0, mz, 0.9, 0.35, z1 - z0), 'sandstone', '#c98a68', { tag: 'shop-step' });
  // Each keeper's goods, set out at the edge of his floor where a buyer can reach them.
  const rng = createRng(hashSeed(id));
  const [from, to] = along ? [x0 + 0.4, x1 - 0.4] : [z0 + 0.4, z1 - 0.4];
  const bays = Math.floor((to - from) / 2.8);
  kit.deco((batch) => {
    for (let i = 0; i < bays; i++) {
      const u = from + ((to - from) * (i + 0.5)) / bays;
      const base = along ? place(u, 0.35, mz, n[1] > 0 ? 0 : Math.PI) : place(mx, 0.35, u, n[0] > 0 ? Math.PI / 2 : -Math.PI / 2);
      const goods = pick(rng, [spiceHeap, pot, sack, basket, brassPot, null]);
      for (let k = 0; k < 4; k++) {
        const x = -0.72 + k * 0.48;
        if (goods === null) piece(batch, 'cloth', UNIT_BOX, base, [x, 0, 0], [0.4, range(rng, 0.14, 0.42), 0.5], pick(rng, DYES));
        else if (goods === pot || goods === brassPot) goods(batch, base, x, 0, range(rng, -0.12, 0.12), range(rng, 0.28, 0.42), rng);
        else (goods as typeof sack)(batch, base, x, 0, range(rng, -0.1, 0.1), rng);
      }
    }
  });
}

/** Over the shops: a low merlon wall toward the square, a kiosk at each end, and store-rooms at the back between them. */
function rangeRoof(kit: CityKit, [x0, z0, x1, z1]: Rect, h: number, front: Side): void {
  const along = front === 'n' || front === 's';
  const [from, to] = along ? [x0, x1] : [z0, z1];
  const across = along ? (z0 + z1) / 2 : (x0 + x1) / 2;
  const back = { n: z0 + 1.25, s: z1 - 1.25, w: x0 + 1.25, e: x1 - 1.25 }[front];
  for (const u of [from + 1.6, to - 1.6]) roofKiosk(kit, along ? u : across, h + 0.14, along ? across : u, true, 1.1);
  for (let u = from + 6.5, i = 0; u < to - 6; u += 6.4, i++) {
    const [long, tall] = [3.2 + (i % 2) * 1.2, 1.9 + (i % 3) * 0.2];
    kit.solid(along ? cs(u, h, back, long, tall, 2.1) : cs(back, h, u, 2.1, tall, long), 'plaster', i % 2 ? '#e3cba0' : '#d9b98c', { tag: 'terrace-room', grime: 0.8 });
    kit.skin(along ? cs(u, h + tall, back, long + 0.3, 0.1, 2.4) : cs(back, h + tall, u, 2.4, 0.1, long + 0.3), 'sandstone', STONE.buff);
  }
  const line = { n: z1, s: z0, w: x1, e: x0 }[front];
  kit.deco((batch) => {
    const count = Math.floor((to - from) / 0.62);
    for (let i = 0; i < count; i++) {
      const u = from + ((to - from) * (i + 0.5)) / count;
      batch.add('sandstone', MERLON, along ? place(u, h + 0.14, line, 0, 0.44, 0.34, 0.14) : place(line, h + 0.14, u, Math.PI / 2, 0.44, 0.34, 0.14), { color: colour(STONE.buff), worldUV: true });
    }
  });
}

type Trade = (kit: CityKit, x: number, z: number, w: number, rng: Rng) => void;

const TRADES: readonly Trade[] = [
  (kit, x, z, w, rng) => table(kit, x, z, w, (b, base) => { for (let u = -w / 2 + 0.4; u < w / 2 - 0.2; u += 0.5) spiceHeap(b, base, u, 0.6, 0, rng); }),
  (kit, x, z, w, rng) => kit.deco((b) => { for (let i = 0; i < 12; i++) pot(b, place(x, 0, z), range(rng, -w / 2 + 0.3, w / 2 - 0.3), 0, range(rng, -0.8, 0.8), range(rng, 0.35, 0.7), rng); }),
  (kit, x, z, w, rng) => table(kit, x, z, w, (b, base) => { for (let u = -w / 2 + 0.3; u < w / 2 - 0.2; u += 0.26) piece(b, 'cloth', UNIT_BOX, base, [u, 0.6, 0], [0.22, range(rng, 0.12, 0.4), 0.6], pick(rng, DYES)); }),
  (kit, x, z, w, rng) => { hearth(kit, x - w / 4, z); hearth(kit, x + w / 4, z); kit.deco((b) => { for (let i = 0; i < 5; i++) basket(b, place(x, 0, z), -w / 2 + 0.4 + i * 0.6, 0, 0.9, rng); }); },
  (kit, x, z, w, rng) => table(kit, x, z, w, (b, base) => { for (let u = -w / 2 + 0.3; u < w / 2 - 0.2; u += 0.36) brassPot(b, base, u, 0.6, range(rng, -0.2, 0.2), range(rng, 0.2, 0.36), rng); }),
  (kit, x, z, w, rng) => kit.deco((b) => { for (let i = 0; i < 9; i++) sack(b, place(x, 0, z), range(rng, -w / 2 + 0.4, w / 2 - 0.4), 0, range(rng, -0.8, 0.8), rng); }),
];

/** One trader's ground: shade, a worn mat, his goods. */
export function pitch(kit: CityKit, x: number, z: number, w: number, d: number, i: number, rng: Rng): void {
  marketShade(kit, x, z, w, d, range(rng, 2.2, 2.5), rng);
  kit.skin(cs(x, 0, z, w - 0.3, 0.03, d - 0.3), 'cloth', ['#b59a6e', '#a8583c', '#8c7a5a', '#5a6474'][i % 4]);
  TRADES[i % TRADES.length](kit, x, z, w, rng);
}

function table(kit: CityKit, x: number, z: number, w: number, goods: (b: Parameters<typeof piece>[0], base: ReturnType<typeof place>) => void): void {
  kit.solid(cs(x, 0, z, w - 0.5, 0.6, 1), 'wood', '#a07c58', { tag: 'stall' });
  kit.deco((batch) => goods(batch, place(x, 0, z)));
}

/** A cook's clay oven with its pan and a bed of coals. */
export function hearth(kit: CityKit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 0.95, 0.62, 0.95), 'plaster', '#b98d63', { tag: 'stall', round: true });
  kit.skin(cs(x, 0.6, z, 0.55, 0.04, 0.55), 'glow', '#c8481a', { round: true });
  kit.skin(cs(x, 0.66, z, 0.85, 0.07, 0.85), 'brass', '#6a5a46', { round: true });
  kit.flames.push({ at: [x, 0.7, z], height: 0.8, smokes: true, covered: true });
}

/** A square stone bench built round a tree (greenery.ts gives the tree its trunk). */
export function treeSeat(kit: CityKit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 3.2, 0.42, 3.2), 'sandstone', '#c58b67', { tag: 'tree-seat' });
  kit.skin(cs(x, 0.42, z, 2.5, 0.04, 2.5), 'dirt', '#a8825a');
}

/** Raised platform with a canopy where stories are told; the ring of listeners stands before it. */
function storyteller(kit: CityKit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 6, 0.4, 5), 'sandstone', '#c98a68', { tag: 'platform' });
  kit.solid(cs(x, 0.4, z, 5.2, 0.35, 4.2), 'sandstone', '#d49a76', { tag: 'platform' });
  kit.skin(cs(x, 0.75, z, 3.6, 0.02, 2.8), 'carpet', '#d8c8c0');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.solid(cs(x + sx * 2.2, 0.75, z + sz * 1.7, 0.1, 2.5, 0.1), 'wood', '#8a4a32', { tag: 'pole' });
  kit.deco((batch) => {
    batch.add('cloth', UNIT_BOX, place(x, 3.25, z, 0, 4.9, 0.05, 3.9), { color: colour('#9c3328') });
    for (const sz of [-1, 1]) batch.add('cloth', UNIT_BOX, place(x, 2.98, z + sz * 1.95, 0, 4.9, 0.3, 0.03), { color: colour('#d8a53a') });
    batch.add('cloth', UNIT_CYLINDER, place(x, 0.77, z + 1, 0, 0.5, 0.18, 0.5), { color: colour('#c88a3a') });
  });
}

/** Free water in rows of jars, under the tree: anyone may stop here, so anyone may be hidden here. */
function waterStall(kit: CityKit, x: number, z: number): void {
  const rng = createRng(88);
  kit.solid(cs(x + 3.2, 0, z, 0.9, 0.7, 2.6), 'brick', '#e8d0bc', { tag: 'stall' });
  kit.deco((batch) => { for (let i = 0; i < 5; i++) pot(batch, place(x + 3.2, 0.7, z - 1 + i * 0.5), 0, 0, 0, 0.5, rng); });
}
