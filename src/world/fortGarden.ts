// Planting and ground wear: flower beds and clipped hedges round the lawns, cypresses and fruit trees,
// gravel walks, worn earth round the well and gates, puddles by the troughs and straw scattered by the stable.
// All of it is flat or low enough to step over; trunks collide.
import { ConeGeometry, IcosahedronGeometry } from 'three';
import { place, type Batcher } from './batch';
import { colour, cs, type Kit } from './fortKit';
import { createRng, pick, range } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

const CYPRESS = new ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0);
const BLOOM = new IcosahedronGeometry(0.5, 0);
const FLOWERS = ['#d8453a', '#e8b030', '#f2ebe0', '#c04a8a', '#e87a2a'].map(colour);
const LEAF = ['#55703a', '#66803f', '#4c6232'];

/** Garden centre lines and the palace court (see fortCourt.ts). */
const CHARBAGH = { x: -96.5, length: 13, across: 26 };
const COURT = { cx: -143.5, x0: -155, x1: -132, half: 11 };

export function addGarden(kit: Kit): void {
  const rng = createRng(2024);
  kit.deco((batch) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bed(batch, CHARBAGH.x + sx * (CHARBAGH.length / 4 + 0.3), sz * (CHARBAGH.across / 4 + 0.6), CHARBAGH.length / 2 - 1.8, CHARBAGH.across / 2 - 2.8, rng);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bed(batch, COURT.cx + sx * 7.6, sz * 6.2, 5.2, 5.4, rng);
    for (const [x, z, w, d, c] of GROUND) ground(batch, x, z, w, d, c);
    for (let i = 0; i < 70; i++) straw(batch, rng);
  });
  for (const [x, z, s] of CYPRESSES) cypress(kit, x, z, s);
}

/** [x, z, w, d, colour]: gravel walks, worn earth, puddles. */
const GROUND: Array<[number, number, number, number, string]> = [
  [-96.5, 0, 13, 1.6, '#d8c9a8'], [-96.5, -8, 13, 1.1, '#d8c9a8'], [-96.5, 8, 13, 1.1, '#d8c9a8'],
  [-95, -13, 5, 4.5, '#8a6c48'], [-97.5, -17.2, 3.6, 1.2, '#4d6670'], [-91.5, -17.2, 3.6, 1.2, '#4d6670'],
  [-77, 0, 2.5, 10, '#a98660'], [-104, -22.5, 5, 6, '#8a6c48'], [-143.5, 0, 22, 1.6, '#e8dcc0'],
  [-143.5, -7.2, 14, 1.1, '#e8dcc0'], [-143.5, 7.2, 14, 1.1, '#e8dcc0'], [-125.5, 0, 3, 7, '#a98660'],
];

function ground(batch: Batcher, x: number, z: number, w: number, d: number, c: string): void {
  const puddle = c === '#4d6670';
  batch.add(puddle ? 'plain' : 'dirt', UNIT_GROUND, place(x, 0.02 + (puddle ? 0.004 : 0), z, 0, w, 1, d), { color: colour(c), worldUV: true });
}

/** A lawn's border: a clipped hedge round the edge and rows of flowers just inside it. */
function bed(batch: Batcher, cx: number, cz: number, w: number, d: number, rng: () => number): void {
  for (const [sx, sz, len, alongX] of [[0, -1, w, true], [0, 1, w, true], [-1, 0, d, false], [1, 0, d, false]] as const) {
    const x = cx + sx * (w / 2 + 0.2);
    const z = cz + sz * (d / 2 + 0.2);
    batch.add('foliage', UNIT_BOX, place(x, 0, z, 0, alongX ? len + 0.4 : 0.4, 0.5, alongX ? 0.4 : len + 0.4), { color: colour(pick(rng, LEAF)) });
  }
  for (let i = 0; i < 26; i++) {
    const onX = i % 2 === 0;
    const t = range(rng, -0.5, 0.5);
    const x = onX ? cx + t * (w - 0.6) : cx + (i % 4 === 1 ? -1 : 1) * (w / 2 - 0.7);
    const z = onX ? cz + (i % 4 === 0 ? -1 : 1) * (d / 2 - 0.7) : cz + t * (d - 0.6);
    const s = range(rng, 0.22, 0.34);
    batch.add('foliage', BLOOM, place(x, 0.05, z, rng() * 6, s, s * 0.8, s), { color: pick(rng, FLOWERS) });
  }
}

function straw(batch: Batcher, rng: () => number): void {
  const x = range(rng, -108, -83);
  const z = range(rng, -25, -13);
  if (x > -100 && z < -19.5) return; // inside the stable
  batch.add('plain', UNIT_BOX, place(x, 0.02, z, rng() * 3, range(rng, 0.25, 0.6), 0.01, 0.04), { color: colour(pick(rng, ['#c9a84a', '#d6b85a', '#b8963c'])) });
}

/** [x, z, scale]: cypresses along the garden axis and the palace channel. */
const CYPRESSES: Array<[number, number, number]> = [
  [-101.5, 3.4, 1], [-101.5, -3.4, 1], [-91.5, 3.4, 1], [-91.5, -3.4, 1],
  [-147.5, 3.6, 1.1], [-147.5, -3.6, 1.1], [-139.5, 3.6, 1.1], [-139.5, -3.6, 1.1], [-130.5, 9, 0.9], [-130.5, -9, 0.9],
];

function cypress(kit: Kit, x: number, z: number, s: number): void {
  kit.collide(cs(x, 0, z, 0.4, 3, 0.4), 'tree');
  kit.skin(cs(x, 0, z, 0.2, 0.8, 0.2), 'wood', '#a07c58', { round: true });
  kit.deco((batch) => {
    batch.add('foliage', CYPRESS, place(x, 0.5, z, 0, 1.1 * s, 5 * s, 1.1 * s), { color: colour('#34502e') });
    batch.add('foliage', CYPRESS, place(x, 0.5, z, 0.4, 0.85 * s, 5.4 * s, 0.85 * s), { color: colour('#3f6035') });
  });
}
