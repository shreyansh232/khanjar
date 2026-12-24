// What a family keeps and does on its roof: rope beds aired, washing, cloth and chillies drying, a clay stove with its
// fuel, a lean-to of thatch. A roof was the largest room of the house, and lived in from evening to morning.
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { DYES, basket, hangingCloth, pot } from '../props';
import { pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { tint, type CityKit } from './cityKit';
import type { Rect } from './types';

/** A flat piece of roof, `y` high. */
export interface Terrace { readonly x: number; readonly z: number; readonly w: number; readonly d: number; readonly y: number }

/** Left clear along the edge, for whoever climbs or jumps over it, m. */
const EDGE = 1.3;
/** One thing to so many square metres. */
const EACH = 11;
/** Share of the stoves that burn in the hour the game plays in. */
const LIT = 0.3;
const QUILTS = ['#cdb48a', '#a3302a', '#2c4a7a', '#d9c49a', '#7d3a5c', '#d8a53a'];

interface Kept {
  /** Room it takes, along x and z; turned round if it only fits that way. */
  readonly size: readonly [number, number];
  readonly put: (kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng) => void;
}

const KEPT: readonly Kept[] = [
  { size: [1.1, 2.1], put: (kit, x, y, z, along, rng) => bed(kit, x, y, z, along, rng) },
  { size: [2.4, 1.1], put: bedsOnEnd },
  { size: [1.7, 0.8], put: jars },
  { size: [2, 1.6], put: chillies },
  { size: [2.6, 4], put: saris },
  { size: [4.4, 1], put: washing },
  { size: [2.2, 1.2], put: stove },
  { size: [2.8, 2.2], put: leanTo },
  { size: [2.4, 1.8], put: matAndBolster },
];

/** Sets things down where there is room for them, `busy` left alone. Never the same thing twice running. */
export function household(kit: CityKit, floor: Terrace, busy: readonly Rect[], rng: Rng): void {
  const used = [...busy];
  const wanted = Math.min(7, Math.round((Math.max(0, floor.w - EDGE * 2) * Math.max(0, floor.d - EDGE * 2)) / EACH));
  const from = Math.floor(rng() * KEPT.length);
  for (let i = 0; i < wanted; i++) {
    const { size, put } = KEPT[(from + i * 4) % KEPT.length];
    const spot = roomFor(kit, floor, size, used, rng);
    if (!spot) continue;
    used.push(spot.taken);
    put(kit, spot.x, floor.y, spot.z, spot.along, rng);
  }
}

function roomFor(kit: CityKit, floor: Terrace, [long, deep]: readonly [number, number], used: readonly Rect[], rng: Rng): { x: number; z: number; along: 'x' | 'z'; taken: Rect } | null {
  for (let attempt = 0; attempt < 14; attempt++) {
    const along = rng() < 0.5 ? 'x' : 'z';
    const [w, d] = along === 'x' ? [long, deep] : [deep, long];
    const [roomX, roomZ] = [floor.w / 2 - EDGE - w / 2, floor.d / 2 - EDGE - d / 2];
    if (roomX < 0 || roomZ < 0) continue;
    const [x, z] = [floor.x + range(rng, -roomX, roomX), floor.z + range(rng, -roomZ, roomZ)];
    const taken: Rect = [x - w / 2 - 0.25, z - d / 2 - 0.25, x + w / 2 + 0.25, z + d / 2 + 0.25];
    if (kit.taken(taken, floor.y) || used.some((r) => r[2] > taken[0] && r[0] < taken[2] && r[3] > taken[1] && r[1] < taken[3])) continue;
    return { x, z, along, taken };
  }
  return null;
}

/** A box `u` along and `v` across from the middle of the spot. */
const boxAt = (x: number, z: number, along: 'x' | 'z') => (u: number, v: number, y: number, long: number, high: number, deep: number) =>
  (along === 'x' ? cs(x + u, y, z + v, long, high, deep) : cs(x + v, y, z + u, deep, high, long));

/** Rope bed: low enough to walk over. */
export function bed(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along === 'x' ? 'z' : 'x'); // `along` is the side it stands by
  kit.solid(at(0, 0, y + 0.3, 1.9, 0.07, 0.95), 'wood', '#a98a68', { tag: 'terrace-charpai' });
  kit.skin(at(0, 0, y + 0.36, 1.8, 0.03, 0.82), 'cloth', pick(rng, QUILTS));
  kit.skin(at(-0.72, 0, y + 0.38, 0.28, 0.12, 0.66), 'cloth', '#e6d8bc');
  for (const s of [-1, 1]) for (const t of [-1, 1]) kit.skin(at(s * 0.9, t * 0.43, y, 0.08, 0.44, 0.08), 'wood', '#8a6a4c');
}

/** Two beds stood on their sides out of the way for the day, quilts over the top: a man can crouch behind them. */
function bedsOnEnd(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along);
  for (const v of [-0.14, 0.14]) {
    kit.solid(at(v, v, y, 1.9, 0.98, 0.1), 'wood', '#9a7a58', { tag: 'terrace-bed' });
    kit.skin(at(v, v + Math.sign(v) * 0.06, y + 0.08, 1.74, 0.82, 0.02), 'sacking', '#cdb48a');
  }
  kit.skin(at(range(rng, -0.4, 0.4), 0, y + 0.42, 0.9, 0.6, 0.46), 'cloth', pick(rng, QUILTS));
}

/** Water jars, three or four in a row on their rings of straw. */
function jars(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  for (let i = 0; i < 4; i++) {
    const size = range(rng, 0.4, 0.55);
    const [u, v] = [-0.6 + i * 0.4, range(rng, -0.1, 0.1)];
    const [px, pz] = along === 'x' ? [x + u, z + v] : [x + v, z + u];
    kit.deco((batch) => pot(batch, place(px, y, pz), 0, 0, 0, size, rng));
    kit.collide(cs(px, y, pz, size * 0.76, size, size * 0.76), 'terrace-pot');
  }
}

/** Chillies, grain or cow-pea spread on a mat to dry. */
function chillies(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along);
  kit.skin(at(0, 0, y, 1.9, 0.015, 1.5), 'cloth', '#c9b184');
  kit.skin(at(-0.1, 0.05, y + 0.015, 1.4, 0.03, 1), 'plain', pick(rng, ['#a8271c', '#8f1f18', '#d8b24a', '#6a7a3a']));
  kit.deco((batch) => basket(batch, place(...(along === 'x' ? [x + 0.75, y + 0.016, z - 0.55] as const : [x - 0.55, y + 0.016, z + 0.75] as const)), 0, 0, 0, rng));
}

/** Lengths of dyed cloth laid out in the sun, held down with bricks. */
function saris(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along === 'x' ? 'z' : 'x');
  for (const [i, v] of [-0.85, 0, 0.85].entries()) {
    const long = range(rng, 2.6, 3.8);
    const dye = pick(rng, DYES).clone().lerp(colour('#e8d8b8'), range(rng, 0.15, 0.45));
    kit.skin(at(range(rng, -0.1, 0.1), v, y, long, 0.012 + i * 0.002, 0.72), 'cloth', `#${dye.getHexString()}`);
    for (const s of [-1, 1]) kit.skin(at((s * long) / 2 - s * 0.12, v, y + 0.01, 0.12, 0.08, 0.24), 'brick', '#d8a184');
  }
}

/** A line of cloth between two poles, which hides whoever stands behind it. */
function washing(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along);
  for (const s of [-1, 1]) kit.solid(at(s * 2.1, 0, y, 0.07, 1.9, 0.07), 'wood', '#7d6248', { tag: 'terrace-pole' });
  kit.skin(at(0, 0, y + 1.84, 4.2, 0.015, 0.015), 'plain', '#6b5a44');
  kit.deco((batch) => {
    for (let u = -1.7; u < 1.8; u += range(rng, 0.62, 0.95)) {
      const dye = pick(rng, DYES).clone().lerp(colour('#f2e8d8'), range(rng, 0.1, 0.7));
      const [px, pz] = along === 'x' ? [x + u, z] : [x, z + u];
      hangingCloth(batch, place(px, y, pz), 0, 1.84, 0, range(rng, 0.45, 0.8), range(rng, 0.8, 1.45), (along === 'x' ? 0 : Math.PI / 2) + range(rng, -0.12, 0.12), dye);
    }
  });
}

/** Clay stove against the wind, dung cakes stacked like plates beside it, a pot on the fire. */
function stove(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along);
  kit.solid(at(-0.55, 0, y, 0.75, 0.32, 0.6), 'plaster', '#a87a54', { tag: 'terrace-stove', grime: 1 });
  kit.skin(at(-0.55, 0.3, y + 0.04, 0.26, 0.18, 0.03), 'dark', '#ffffff');
  kit.skin(at(-0.55, -0.38, y, 1.1, 0.62, 0.1), 'plaster', '#b98a62', { grime: 1 });
  const on = (u: number, v: number): [number, number] => (along === 'x' ? [x + u, z + v] : [x + v, z + u]);
  kit.deco((batch) => {
    const [px, pz] = on(-0.55, 0);
    pot(batch, place(px, y + 0.32, pz), 0, 0, 0, 0.34, rng);
    for (const [u, v, high] of [[0.35, -0.15, 0.55], [0.7, 0.15, 0.4], [0.3, 0.25, 0.25]] as const) {
      const [cx, cz] = on(u, v);
      for (let i = 0; i * 0.07 < high; i++) batch.add('plain', UNIT_CYLINDER, place(cx + range(rng, -0.02, 0.02), y + i * 0.07, cz, i, 0.34, 0.055, 0.34), { color: tint('#7a5f40', range(rng, 0.85, 1.1)) });
    }
  });
  kit.collide(at(0.5, 0, y, 0.8, 0.45, 0.7), 'terrace-stove');
  const [fx, fz] = on(-0.55, 0.15);
  if (rng() < LIT) kit.flames.push({ at: [fx, y + 0.5, fz], height: 1.1, smokes: true, covered: true });
}

/** Thatch on four sticks: shade for whoever works up here, and a step on the way up to the next roof. */
function leanTo(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along);
  for (const s of [-1, 1]) for (const t of [-1, 1]) kit.solid(at(s * 1.2, t * 0.9, y, 0.09, 1.75, 0.09), 'timber', '#8f7052', { tag: 'terrace-pole' });
  kit.solid(at(0, 0, y + 1.75, 2.8, 0.16, 2.2), 'thatch', '#b9a26c', { tag: 'terrace-thatch' });
  kit.deco((batch) => {
    // Ragged at the eaves.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const [bx, bz] = along === 'x' ? [x - 1.1 + i * 0.55, z + s * 1.12] : [x + s * 1.12, z - 1.1 + i * 0.55];
      batch.add('thatch', UNIT_BOX, place(bx, y + 1.6 + range(rng, -0.05, 0.03), bz, along === 'x' ? 0 : Math.PI / 2, 0.52, 0.22, 0.1), { color: tint('#b09a62', range(rng, 0.9, 1.08)) });
    }
  });
  const [mx, mz] = along === 'x' ? [x - 0.5, z] : [x, z - 0.5];
  kit.skin(cs(mx, y, mz, 1.3, 0.02, 1.3), 'cloth', pick(rng, QUILTS));
}

/** A mat to sit on, with a bolster, a tray and a jug. */
function matAndBolster(kit: CityKit, x: number, y: number, z: number, along: 'x' | 'z', rng: Rng): void {
  const at = boxAt(x, z, along);
  kit.skin(at(0, 0, y, 2.3, 0.016, 1.6), 'carpet', '#ffffff');
  for (const u of [-0.6, 0.5]) kit.skin(at(u, -0.6, y + 0.016, 0.75, 0.2, 0.24), 'cloth', pick(rng, QUILTS));
  kit.deco((batch) => pot(batch, place(...(along === 'x' ? [x + 0.2, y + 0.016, z + 0.3] as const : [x + 0.3, y + 0.016, z + 0.2] as const)), 0, 0, 0, 0.24, rng));
}
