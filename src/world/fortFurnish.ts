// Furniture and fittings, built from boxes: every solid one is a collider as well as a visual (fortKit.ts).
// Positions are centres on the floor; `rot` 1 turns an item a quarter so its long side runs along z.
import { IcosahedronGeometry } from 'three';
import { place } from './batch';
import { NORMALS, type SideKey } from './fortBuild';
import { colour, cs, type Kit } from './fortKit';

const WOODS = ['#d4b088', '#dcbc94', '#c8a47c'];
const JUTE = '#c2a77a';
const CLOTHS = ['#a3302a', '#2c4a7a', '#d08a2a', '#2f7048', '#7a2f5c', '#d8c9a8'];
export const cloth = (i: number): string => CLOTHS[((i % CLOTHS.length) + CLOTHS.length) % CLOTHS.length];

const swap = (rot: number, a: number, b: number): [number, number] => (rot ? [b, a] : [a, b]);

/** Rope bed: a low solid (steppable) with legs, frame, rope weave and a folded quilt. */
export function charpai(kit: Kit, x: number, z: number, rot: number, quilt = 0): void {
  const [w, d] = swap(rot, 1.0, 2.0);
  kit.solid(cs(x, 0, z, w, 0.42, d), 'wood', WOODS[0], { tag: 'fort-bed' });
  kit.skin(cs(x, 0.4, z, w - 0.14, 0.03, d - 0.14), 'cloth', '#cdb48a');
  const [qw, qd] = swap(rot, 0.86, 0.7);
  const [ox, oz] = swap(rot, 0, 0.55);
  kit.skin(cs(x + ox, 0.42, z + oz, qw, 0.07, qd), 'cloth', cloth(quilt));
  const [bw, bd] = swap(rot, 0.5, 0.2);
  kit.skin(cs(x - ox, 0.44, z - oz * 1.5, bw, 0.12, bd), 'cloth', '#efe4cc');
}

/** A cylindrical bolster cushion lying on the floor or a carpet. */
export function bolster(kit: Kit, x: number, z: number, rot: number, color: string, y = 0.02): void {
  const [w, d] = swap(rot, 0.8, 0.26);
  kit.skin(cs(x, y, z, w, 0.24, d), 'cloth', color);
  const [tw, td] = swap(rot, 0.84, 0.18);
  kit.skin(cs(x, y + 0.03, z, tw, 0.18, td), 'brass', '#ffffff');
}

/** A flat woven rug on the floor. */
export function rug(kit: Kit, x: number, z: number, w: number, d: number, color: string, y = 0.02): void {
  kit.skin(cs(x, y, z, w, 0.015, d), 'carpet', color);
}

export function table(kit: Kit, x: number, z: number, w: number, d: number, h = 0.8, mat: 'wood' | 'marble' = 'wood'): void {
  kit.solid(cs(x, h - 0.08, z, w, 0.08, d), mat, mat === 'wood' ? WOODS[1] : '#efe6d4', { tag: 'fort-furniture' });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) kit.solid(cs(x + sx * (w / 2 - 0.08), 0, z + sz * (d / 2 - 0.08), 0.09, h - 0.08, 0.09), 'wood', WOODS[2], { tag: 'fort-furniture' });
  }
}

export function bench(kit: Kit, x: number, z: number, rot: number): void {
  const [w, d] = swap(rot, 1.8, 0.4);
  kit.solid(cs(x, 0, z, w, 0.42, d), 'wood', WOODS[1], { tag: 'fort-furniture' });
}

/** Low writing desk (daftari) with an open ledger, an inkpot and a pen box. */
export function desk(kit: Kit, x: number, y: number, z: number, rot: number): void {
  const [w, d] = swap(rot, 1.3, 0.7);
  kit.solid(cs(x, y, z, w, 0.34, d), 'wood', WOODS[2], { tag: 'fort-desk' });
  kit.skin(cs(x, y + 0.34, z, w - 0.5, 0.04, d - 0.3), 'plaster', '#efe4cc');
  kit.skin(cs(x + (rot ? 0 : 0.45), y + 0.34, z + (rot ? 0.45 : 0), 0.14, 0.1, 0.14), 'dark', '#ffffff');
  const [pw, pd] = swap(rot, 0.4, 0.1);
  kit.skin(cs(x - (rot ? 0 : 0.4), y + 0.34, z - (rot ? 0.4 : 0), pw, 0.06, pd), 'brass', '#ffffff');
}

/** Studded chest with brass corners. */
export function chest(kit: Kit, x: number, z: number, rot: number, tag = 'fort-chest', size = 1): void {
  const [w, d] = swap(rot, 1.0 * size, 0.6 * size);
  kit.solid(cs(x, 0, z, w, 0.62, d), 'wood', '#b98f66', { tag });
  const [bw, bd] = swap(rot, 1.04 * size, 0.1);
  kit.skin(cs(x, 0.1, z, bw, 0.4, bd), 'brass', '#ffffff');
  kit.skin(cs(x, 0.5, z, w + 0.04, 0.05, d + 0.04), 'brass', '#ffffff');
}

/** Position `u` along a wall unit whose front faces `face`, and `out` metres in front of its centre. */
function onFront(x: number, z: number, face: SideKey, u: number, out: number): [number, number] {
  const n = NORMALS[face];
  return [x + n.z * u + n.x * out, z - n.x * u + n.z * out];
}

/** A cubby-shelf cabinet against a wall, its front facing `face`, packed with scrolls and ledgers. */
export function scrollShelf(kit: Kit, x: number, z: number, face: SideKey, length: number, seed = 0): void {
  const depth = 0.45;
  const alongX = face === 'n' || face === 's';
  kit.solid(cs(x, 0, z, alongX ? length : depth, 2.4, alongX ? depth : length), 'wood', WOODS[0], { tag: 'fort-shelf' });
  const tints = ['#efe4cc', '#d8c298', '#a9553a', '#c9ab70'];
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < Math.floor(length / 0.3); i++) {
      const [px, pz] = onFront(x, z, face, -length / 2 + 0.2 + i * 0.3, depth / 2 + 0.03);
      kit.skin(cs(px, 0.3 + r * 0.55, pz, alongX ? 0.2 : 0.07, 0.24, alongX ? 0.07 : 0.2), 'plain', tints[(i * 7 + r * 3 + seed) % 4]);
    }
    const [sx, sz] = onFront(x, z, face, 0, depth / 2 + 0.02);
    kit.skin(cs(sx, 0.22 + r * 0.55, sz, alongX ? length : 0.05, 0.04, alongX ? 0.05 : length), 'wood', WOODS[2]);
  }
}

/** A rack of spears and shields standing against a wall, front facing `face`. */
export function weaponRack(kit: Kit, x: number, z: number, face: SideKey, length = 1.8): void {
  const alongX = face === 'n' || face === 's';
  kit.solid(cs(x, 0, z, alongX ? length : 0.4, 1.0, alongX ? 0.4 : length), 'wood', WOODS[2], { tag: 'fort-rack' });
  for (let i = 0; i < 5; i++) {
    const [px, pz] = onFront(x, z, face, -length / 2 + 0.2 + i * (length - 0.4) / 4, 0.12);
    kit.skin(cs(px, 0, pz, 0.05, 2.1, 0.05), 'wood', '#8a6a4c');
    kit.skin(cs(px, 2.1, pz, 0.08, 0.2, 0.08), 'brass', '#ffffff');
  }
  const [sx, sz] = onFront(x, z, face, 0, 0.26);
  kit.skin(cs(sx, 1.0, sz, alongX ? 0.62 : 0.06, 0.62, alongX ? 0.06 : 0.62), 'brass', '#ffffff');
}

/** Powder keg: a banded cylinder. */
export function keg(kit: Kit, x: number, y: number, z: number, r = 0.55): void {
  kit.add(cs(x, y, z, r, 0.8, r), 'wood', '#c49a6c', { hit: 'prop', tag: 'fort-keg', round: true });
  for (const h of [0.15, 0.6]) kit.add(cs(x, y + h, z, r + 0.03, 0.05, r + 0.03), 'dark', '#ffffff', { round: true });
}

export function crate(kit: Kit, x: number, y: number, z: number, s = 0.8, h = s): void {
  kit.solid(cs(x, y, z, s, h, s), 'wood', '#c8a886', { tag: 'fort-crate' });
}

export function sacks(kit: Kit, x: number, z: number, w: number, d: number): void {
  kit.solid(cs(x, 0, z, w, 0.8, d), 'plain', JUTE, { tag: 'fort-sacks' });
  kit.skin(cs(x, 0.8, z, w * 0.8, 0.12, d * 0.8), 'plain', '#b89462');
}

/** An iron brazier on three legs, its bowl heaped with glowing coals. */
export function brazier(kit: Kit, x: number, z: number, y = 0): void {
  for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [0, 0.26]]) kit.skin(cs(x + dx, y, z + dz, 0.07, 0.5, 0.07), 'dark', '#8a8a8a');
  kit.add(cs(x, y + 0.3, z, 0.72, 0.1, 0.72), 'brass', '#5a4a30', { hit: 'prop', tag: 'fort-brazier', round: true });
  kit.add(cs(x, y + 0.5, z, 0.78, 0.2, 0.78), 'brass', '#7a6038', { hit: 'prop', tag: 'fort-brazier', round: true });
  kit.add(cs(x, y + 0.66, z, 0.6, 0.05, 0.6), 'glow', '#ff7a2a', { round: true });
  kit.skin(cs(x, y + 0.68, z, 0.3, 0.12, 0.3), 'glow', '#ffc060');
}

/** A floor lamp: a brass stand carrying a glowing oil lamp. */
export function lampStand(kit: Kit, x: number, z: number, y = 0): void {
  kit.solid(cs(x, y, z, 0.14, 1.5, 0.14), 'brass', '#ffffff', { tag: 'fort-lamp' });
  kit.skin(cs(x, y + 1.5, z, 0.34, 0.06, 0.34), 'brass', '#ffffff');
  kit.skin(cs(x, y + 1.56, z, 0.2, 0.24, 0.2), 'glow', '#ffffff');
}

/** A lamp hanging from the ceiling on a chain. */
export function hangingLamp(kit: Kit, x: number, z: number, ceiling: number, drop = 1.2): void {
  kit.skin(cs(x, ceiling - drop, z, 0.03, drop, 0.03), 'brass', '#ffffff');
  kit.skin(cs(x, ceiling - drop - 0.36, z, 0.4, 0.06, 0.4), 'brass', '#ffffff');
  kit.skin(cs(x, ceiling - drop - 0.3, z, 0.26, 0.3, 0.26), 'glow', '#ffffff');
}

/** A raised platform (dais, farsh) with a rim. */
export function dais(kit: Kit, x: number, z: number, w: number, d: number, h: number, mat: 'marble' | 'wood' | 'plaster', color: string): void {
  kit.solid(cs(x, 0, z, w, h, d), mat, color, { tag: 'fort-dais' });
}

export function jar(kit: Kit, x: number, z: number, r = 0.5, h = 0.9): void {
  kit.add(cs(x, 0, z, r, h, r), 'plain', '#9c4f30', { hit: 'prop', tag: 'fort-jar', round: true });
  kit.add(cs(x, h, z, r * 0.6, 0.12, r * 0.6), 'plain', '#7a3e1a', { round: true });
}

const HEAP = new IcosahedronGeometry(0.5, 1);
const STRAW = ['#c9a84a', '#d6b85a', '#b8963c'];

/** A heap of straw: a faceted mound over a box collider that holds it (`w` x `d`, `h` high). */
export function hayHeap(kit: Kit, x: number, z: number, w: number, d: number, h = 0.9): void {
  kit.collide(cs(x, 0, z, w, h, d), 'fort-hay');
  kit.deco((batch) => {
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.22;
      batch.add('foliage', HEAP, place(x + (i - 1) * w * 0.12, h * 0.3 + i * h * 0.22, z - (i - 1) * d * 0.1, i, w * k, h * 1.5 * k, d * k), { color: colour(STRAW[i]) });
    }
  });
}
