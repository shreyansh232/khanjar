// Full sacks: the shapes of one standing, and one laid on its side as they are stacked. Only what is seen: whoever lays
// them puts a plain block under them to stop a man.
import { type BufferGeometry, LatheGeometry, SphereGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { place, type Batcher } from './batch';
import { colour } from './fortKit';

export type Triple = readonly [number, number, number];

/** A full sack one metre across and high, standing on y = 0: broad at the foot, drawn in at the neck. */
export const SACK = new LatheGeometry([[0, 0], [0.42, 0.01], [0.5, 0.25], [0.48, 0.65], [0.4, 0.9], [0.3, 1]].map(([r, y]) => new Vector2(r, y)), 12);
/** What heaps up in a mouth, a metre across. */
export const HEAPED = new SphereGeometry(0.5, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2);
export const JUTE = ['#c2a77a', '#b39668', '#cbb288'];

/** The same sack sewn shut and lying, one metre each way, on y = 0: its foot toward -x, its mouth toward +x. */
export const LYING = lying();
/** A sack as it lies in a stack, long by across, m. */
const LAID = { long: 0.75, across: 0.45 } as const;

/** Sacks over one block: `at` the middle of its foot, `size` across x, high and across z. Every other course crosses. */
export function layCourse(batch: Batcher, [x, y, z]: Triple, [w, high, d]: Triple, nth: number, colours: readonly string[]): void {
  const turned = (d > w) !== (nth % 2 === 1);
  const [length, breadth] = turned ? [d, w] : [w, d];
  const along = Math.max(1, Math.round(length / LAID.long));
  const over = Math.max(1, Math.round(breadth / LAID.across));
  const size: Triple = [length / along, high * 1.06, (breadth / over) * 1.06];
  for (let a = 0; a < along; a++) {
    for (let b = 0; b < over; b++) {
      const u = ((a + 0.5) / along - 0.5) * length;
      const v = ((b + 0.5) / over - 0.5) * breadth;
      // Mouths not all one way, and none quite straight.
      const askew = (((a * 3 + b * 2 + nth) % 5) - 2) * 0.04;
      const turn = (turned ? Math.PI / 2 : 0) + ((a + b + nth) % 2) * Math.PI + askew;
      laySack(batch, turned ? [x + v, y, z + u] : [x + u, y, z + v], turn, size, colours[(a + 2 * b + nth) % colours.length]);
    }
  }
}

/** One lying sack on the point `at`, turned `turn` from the x axis, `size` long, high and across. */
export function laySack(batch: Batcher, [x, y, z]: Triple, turn: number, [long, high, across]: Triple, color: string): void {
  batch.add('cloth', LYING, place(x, y, z, turn, long, high, across), { color: colour(color) });
}

/** Tipped over, its mouth closed by what is heaped in it, and squared a little by its own weight. */
function lying(): BufferGeometry {
  const mouth = HEAPED.clone().scale(0.6, 0.2, 0.6).translate(0, 1, 0);
  const sack = mergeGeometries([SACK.clone(), mouth])!;
  sack.rotateZ(-Math.PI / 2).translate(-0.55, 0, 0).scale(1 / 1.1, 1, 1);
  const at = sack.getAttribute('position');
  const squared = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.7;
  for (let i = 0; i < at.count; i++) {
    const [y, z] = [at.getY(i), at.getZ(i)];
    const round = Math.hypot(y, z);
    if (round > 0) at.setXYZ(i, at.getX(i), round * squared(y / round), round * squared(z / round));
  }
  return sack.translate(0, 0.5, 0);
}
