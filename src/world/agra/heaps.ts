// Goods as they lie about an open market: in heaps, stacks and rows and on cloths on the ground, with room to stand round
// each. Whatever is higher than a man's knee is meant to be climbed and is solid as it looks; what lies lower is stepped over.
import { LatheGeometry, Matrix4, TorusGeometry, Vector2 } from 'three';
import { place, type Batcher } from '../batch';
import { colour, cs } from '../fortKit';
import type { MaterialKey } from '../materials';
import { DYES, basket, brassPot, piece, pot, rolledCarpet, sack, spiceHeap } from '../props';
import { pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER, UNIT_GROUND } from '../shapes';
import type { CityKit } from './cityKit';
import { scatter, type Look } from './wear';

/** Loose stuff as it slides to rest: steep at the crown, running out at the foot. */
const SLUMP = new LatheGeometry([[0.5, 0], [0.42, 0.2], [0.33, 0.48], [0.22, 0.78], [0.1, 0.96], [0, 1]].map(([x, y]) => new Vector2(x, y)), 12);
const COIL = new TorusGeometry(0.4, 0.09, 6, 16).rotateX(Math.PI / 2);
const LYING = new Matrix4().makeRotationX(Math.PI / 2);
const HIDES = ['#8a4a2c', '#6e3b26', '#a4603a'];

/** What a man could tip out of a cart: `mat` in a heap of `r` by `h`, no taller than a step on a step, so that it can be walked over. */
export function mound(kit: CityKit, x: number, z: number, r: number, h: number, mat: MaterialKey, hex: string, rng: Rng): void {
  kit.collide(cs(x, 0, z, r * 1.6, h * 0.46, r * 1.6), 'heap');
  kit.collide(cs(x, 0, z, r * 0.9, h * 0.88, r * 0.9), 'heap');
  kit.deco((batch) => {
    batch.add(mat, SLUMP, place(x, -0.03, z, range(rng, 0, 3), r * 2.1, h, r * 1.9), { color: colour(hex) });
    for (let i = 0; i < 2; i++) {
      const a = range(rng, 0, Math.PI * 2);
      batch.add(mat, SLUMP, place(x + Math.cos(a) * r * 0.5, -0.03, z + Math.sin(a) * r * 0.5, a, r * 1.5, h * range(rng, 0.5, 0.75), r * 1.2), { color: colour(hex) });
    }
  });
}

/** Round things of one kind laid side by side, each row of the pile resting in the hollows of the one below. */
export interface Pile {
  readonly x: number;
  readonly z: number;
  readonly along: 'x' | 'z';
  /** How many lie on the ground, and how many rows high. */
  readonly across: number;
  readonly rows: number;
  readonly thick: number;
  readonly long: number;
  readonly mat: MaterialKey;
  readonly hexes: readonly string[];
}

export function pile(kit: CityKit, { x, z, along, across, rows, thick, long, mat, hexes }: Pile, rng: Rng): void {
  const [rise, wide] = [thick * 0.87, across * thick];
  const h = thick + (rows - 1) * rise;
  kit.collide(along === 'x' ? cs(x, 0, z, long, h * 0.94, wide) : cs(x, 0, z, wide, h * 0.94, long), 'pile');
  kit.deco((batch) => {
    const frame = place(x, 0, z, along === 'x' ? Math.PI / 2 : 0);
    for (let row = 0; row < rows; row++) for (let i = 0; i < across - row; i++) {
      const at = place((i - (across - row - 1) / 2) * thick, thick / 2 + row * rise, range(rng, -0.05, 0.05) * long, range(rng, -0.02, 0.02));
      batch.add(mat, UNIT_CYLINDER, frame.clone().multiply(at).multiply(LYING).multiply(place(0, -long / 2, 0, 0, thick * 0.97, long, thick * 0.97)), { color: colour(pick(rng, hexes)) });
    }
  });
}

/** A saddle or a pack frame: the roll of the seat and a flap on either side. `at` is the middle of the seat's underside. */
export function saddle(batch: Batcher, at: Matrix4, rng: Rng): void {
  batch.add('leather', UNIT_CYLINDER, at.clone().multiply(place(0, 0.05, -0.3)).multiply(LYING).multiply(place(0, 0, 0, 0, 0.5, 0.6, 0.3)), { color: colour(pick(rng, HIDES)) });
  for (const s of [-1, 1]) batch.add('leather', UNIT_BOX, at.clone().multiply(place(s * 0.24, -0.42, 0, 0, 0.03, 0.5, 0.42)), { color: colour('#7a4028') });
}

export function coil(batch: Batcher, x: number, y: number, z: number, size: number): void {
  batch.add('sacking', COIL, place(x, y + size * 0.09, z, x, size, size, size), { color: colour('#b39a6a') });
}

/** Tack taken off the animals: saddles in a heap on straw with their girths and ropes. */
export function tack(kit: CityKit, x: number, z: number, rng: Rng): void {
  scatter(kit, 'straw', [x - 1.4, z - 1, x + 1.4, z + 1], 5, 1.5, rng);
  kit.collide(cs(x, 0, z, 2, 0.84, 1.1), 'pile');
  kit.deco((batch) => {
    for (let i = 0; i < 3; i++) saddle(batch, place(x - 0.66 + i * 0.66, 0.42, z + range(rng, -0.1, 0.1), range(rng, -0.15, 0.15)), rng);
    for (const u of [-0.3, 0.34]) saddle(batch, place(x + u, 0.74, z, range(rng, -0.4, 0.4)), rng);
    coil(batch, x - 1.35, 0, z + 0.5, 0.8);
    coil(batch, x + 1.3, 0, z - 0.4, 0.7);
    coil(batch, x + 1.34, 0.12, z - 0.36, 0.64);
  });
}

/** Water jars in rows on straw. */
export function jars(kit: CityKit, x: number, z: number, across: number, deep: number, rng: Rng): void {
  const [w, d] = [across * 0.46, deep * 0.68];
  kit.collide(cs(x, 0, z, w, 0.45, d), 'kept');
  kit.deco((batch) => {
    const base = place(x, 0, z, 0.08);
    batch.add('thatch', UNIT_BOX, base.clone().multiply(place(0, 0, 0, 0, w + 0.3, 0.05, d + 0.3)), { color: colour('#bda670') });
    for (let i = 0; i < across * deep; i++) {
      const [u, v] = [(i % across) - (across - 1) / 2, Math.floor(i / across) - (deep - 1) / 2];
      pot(batch, base, u * 0.46, 0.04, v * 0.68, range(rng, 0.38, 0.62), rng);
    }
  });
}

type Lay = (batch: Batcher, base: Matrix4, rng: Rng) => void;

/** What pedlars set out on a cloth, in the cloth's own frame (2.2 by 1.5 m). */
const WARES = {
  brass: (batch, base, rng) => { for (let i = 0; i < 8; i++) brassPot(batch, base, -0.8 + (i % 4) * 0.52, 0.02, i < 4 ? -0.32 : 0.28, range(rng, 0.24, 0.42), rng); },
  spice: (batch, base, rng) => {
    for (let i = 0; i < 6; i++) spiceHeap(batch, base, -0.6 + (i % 3) * 0.6, 0.02, i < 3 ? -0.32 : 0.3, rng);
    for (const v of [-0.4, 0.3]) sack(batch, base, 1.35, 0, v, rng);
  },
  cotton: (batch, base, rng) => {
    for (let i = 0; i < 5; i++) rolledCarpet(batch, base, -0.35, i > 2 ? 0.22 : 0.02, -0.45 + (i % 3) * 0.27 + (i > 2 ? 0.13 : 0), 1.2, rng);
    for (let i = 0; i < 4; i++) piece(batch, 'cloth', UNIT_BOX, base, [0.7, 0.02, -0.5 + i * 0.32], [0.5, range(rng, 0.1, 0.32), 0.27], pick(rng, DYES), range(rng, -0.1, 0.1));
  },
  baskets: (batch, base, rng) => { for (let i = 0; i < 7; i++) basket(batch, base, -0.8 + (i % 4) * 0.52, 0.02, i < 4 ? -0.36 : 0.26, rng); },
} satisfies Record<string, Lay>;

/** A pedlar's cloth on the ground with his wares on it: low enough to step across. */
export function spread(kit: CityKit, x: number, z: number, yaw: number, wares: keyof typeof WARES, rng: Rng): void {
  const alongX = Math.abs(Math.cos(yaw)) > 0.7;
  kit.collide(alongX ? cs(x, 0, z, 2, 0.28, 1.2) : cs(x, 0, z, 1.2, 0.28, 2), 'kept');
  kit.deco((batch) => {
    const base = place(x, 0, z, yaw);
    batch.add('cloth', UNIT_GROUND, base.clone().multiply(place(0, 0.034, 0, 0, 2.2, 1, 1.5)), { color: colour(pick(rng, ['#b59a6e', '#a8583c', '#c9b48c', '#5a6474'])) });
    WARES[wares](batch, base, rng);
  });
}

/** Ground marked by what is worked or burnt there. */
export function stain(kit: CityKit, look: Look, x: number, z: number, r: number, rng: Rng): void {
  scatter(kit, look, [x - r * 0.6, z - r * 0.6, x + r * 0.6, z + r * 0.6], Math.round(4 + r * 1.5), r * 1.2, rng);
}
