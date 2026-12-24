// Planting and ground wear: flower beds and clipped hedges round the lawns, cypresses and fruit trees,
// gravel walks, worn earth round the well and gates, puddles by the troughs and straw scattered by the stable.
// All of it is flat or low enough to step over; trunks collide.
import { place, type Batcher } from './batch';
import { colour, cs, type Kit } from './fortKit';
import { createRng, pick, range } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

/** Roses red, white and pink, marigolds gold and orange. */
const FLOWERS = [
  { species: 'rose', bloom: 0xb23028 }, { species: 'marigold', bloom: 0xe0a62a }, { species: 'rose', bloom: 0xe9dfd2 },
  { species: 'rose', bloom: 0xb8597f }, { species: 'marigold', bloom: 0xd9701f },
] as const;
const HEDGE_LEAF = '#3a4a26';

/** Garden centre lines and the palace court (see fortCourt.ts). */
const CHARBAGH = { x: -96.5, length: 13, across: 26 };
const COURT = { cx: -143.5, x0: -155, x1: -132, half: 11 };

export function addGarden(kit: Kit): void {
  for (const [x, z, s] of FRUIT_TREES) fruitTree(kit, x, z, s);
  for (const [x, z] of LAMPS) courtLamp(kit, x, z);
  const rng = createRng(2024);
  kit.deco((batch) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bed(batch, CHARBAGH.x + sx * (CHARBAGH.length / 4 + 0.3), sz * (CHARBAGH.across / 4 + 0.6), CHARBAGH.length / 2 - 1.8, CHARBAGH.across / 2 - 2.8, rng);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parterre(batch, COURT.cx + sx * 7.6, sz * 6.2, 6.4, 6.6, rng);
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
  // Over the court's paving and lawns, under the parterre beds, which a walk ends against.
  batch.add(puddle ? 'water' : 'dirt', UNIT_GROUND, place(x, puddle ? 0.024 : 0.017, z, 0, w, 1, d), { color: colour(c), worldUV: true });
}

/** A lawn's border: a clipped hedge round the edge and rows of flowers just inside it. */
function bed(batch: Batcher, cx: number, cz: number, w: number, d: number, rng: () => number): void {
  for (const s of [-1, 1]) {
    hedge(batch, cx, cz + s * (d / 2 + 0.2), w + 0.4, true, 0.5);
    hedge(batch, cx + s * (w / 2 + 0.2), cz, d + 0.4, false, 0.5);
  }
  for (let i = 0; i < 34; i++) {
    const onX = i % 2 === 0;
    const t = range(rng, -0.5, 0.5);
    const x = onX ? cx + t * (w - 0.6) : cx + (i % 4 === 1 ? -1 : 1) * (w / 2 - 0.6);
    const z = onX ? cz + (i % 4 === 0 ? -1 : 1) * (d / 2 - 0.6) : cz + t * (d - 0.6);
    batch.plant({ ...pick(rng, FLOWERS), x, z, h: range(rng, 0.32, 0.46) });
  }
}

/** A clipped hedge `length` long: a dark heart with leaves all over it. */
export function hedge(batch: Batcher, x: number, z: number, length: number, alongX: boolean, h: number): void {
  const [w, d] = alongX ? [length, h * 0.7] : [h * 0.7, length];
  batch.add('foliage', UNIT_BOX, place(x, 0, z, 0, w, h * 0.86, d), { color: colour(HEDGE_LEAF) });
  const count = Math.ceil(length / (h * 0.95));
  for (let i = 0; i < count; i++) {
    const at = ((i + 0.5) / count - 0.5) * length;
    batch.plant({ species: 'hedge', x: alongX ? x + at : x, z: alongX ? z : z + at, h, turn: alongX ? 0 : Math.PI / 2 });
  }
}

/** Tufts of real blades over a lawn `w` by `d`. */
export function lawn(batch: Batcher, x: number, z: number, w: number, d: number): void {
  const rng = createRng(Math.floor(Math.abs(x * 7 + z * 13)) + 5);
  for (let i = 0; i < w * d * TUFTS; i++) {
    batch.plant({ species: 'grass', x: x + range(rng, -0.5, 0.5) * w, z: z + range(rng, -0.5, 0.5) * d, h: range(rng, 0.09, 0.16), girth: 2.4 });
  }
}
/** Tufts to the square metre. */
const TUFTS = 9;

/** Concentric rings of flowers in alternating colours round a bright centre, in a palace bed. */
function parterre(batch: Batcher, cx: number, cz: number, w: number, d: number, rng: () => number): void {
  const half = Math.min(w, d) / 2 - 0.55;
  for (let k = 0; k < 4; k++) {
    const s = half - k * 0.62;
    if (s < 0.3) break;
    const n = Math.max(4, Math.floor((8 * s) / 0.36));
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 4;
      const side = Math.floor(t);
      const f = (t - side) * 2 - 1;
      const [x, z] = side === 0 ? [f * s, -s] : side === 1 ? [s, f * s] : side === 2 ? [-f * s, s] : [-s, -f * s];
      batch.plant({ ...FLOWERS[(k * 2 + (i % 2)) % FLOWERS.length], x: cx + x, z: cz + z, h: range(rng, 0.26, 0.36) });
    }
  }
  batch.plant({ ...FLOWERS[0], x: cx, z: cz, h: 0.8 });
  for (const [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) batch.add('plain', UNIT_BOX, place(cx + sx * (half + 0.3), 0.025, cz + sz * (half + 0.3), 0, sz ? 0.3 : 0.4, 0.01, sz ? 0.4 : 0.3), { color: colour('#e8dcc0') });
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

/** [x, z, scale]: mango and pomegranate in the palace court's corners. */
const FRUIT_TREES: Array<[number, number, number]> = [[-153, 8, 1], [-153, -8, 0.9], [-136, 8, 0.9], [-136, -8, 1.05]];
const LAMPS: Array<[number, number]> = [[-152.2, 1.8], [-152.2, -1.8], [-134.5, 1.8], [-134.5, -1.8], [-130.4, 6], [-130.4, -6]];

/** A mango with a heavy, rounded crown. */
function fruitTree(kit: Kit, x: number, z: number, s: number): void {
  kit.collide(cs(x, 0, z, 0.5, 4, 0.5), 'tree');
  kit.deco((batch) => batch.plant({ species: 'mango', x, z, h: 5.6 * s }));
}

/** A marble lamp pillar with a glowing lantern. */
function courtLamp(kit: Kit, x: number, z: number): void {
  kit.solid(cs(x, 0, z, 0.3, 1.9, 0.3), 'marble', '#f4ede2', { tag: 'fort-lamppost' });
  kit.skin(cs(x, 0.0, z, 0.5, 0.25, 0.5), 'marble', '#f4ede2');
  kit.skin(cs(x, 1.9, z, 0.5, 0.1, 0.5), 'marble', '#f4ede2');
  kit.skin(cs(x, 2.0, z, 0.28, 0.45, 0.28), 'glow', '#ffffff');
  kit.skin(cs(x, 2.45, z, 0.4, 0.08, 0.4), 'brass', '#ffffff');
}

function cypress(kit: Kit, x: number, z: number, s: number): void {
  kit.collide(cs(x, 0, z, 0.4, 3, 0.4), 'tree');
  kit.deco((batch) => batch.plant({ species: 'cypress', x, z, h: 6 * s }));
}
