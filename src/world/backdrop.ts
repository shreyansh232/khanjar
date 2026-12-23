// The fort's shade trees: a trunk and a crown of many small lumps. (The city's own trees are instanced: agra/trees.ts.)
import { Color, IcosahedronGeometry } from 'three';
import { place, type Batcher } from './batch';
import { pick, range, type Rng } from './rand';
import { UNIT_CYLINDER } from './shapes';

const LEAF_TONES = ['#5a6638', '#66703f', '#4c5a32', '#707a48'].map((c) => new Color(c));
const CANOPY = new IcosahedronGeometry(0.5, 1);

/** A neem: trunk and a crown of many small lumps (reads as leafy rather than one green ball). */
export function neemTree(batch: Batcher, x: number, z: number, s: number, rng: Rng): void {
  batch.add('wood', UNIT_CYLINDER, place(x, 0, z, 0, 0.45 * s, 4.5 * s, 0.45 * s), { color: new Color('#6a5444') });
  for (let k = 0; k < 9; k++) {
    const r = range(rng, 1.6, 2.8) * s;
    const at = place(x + range(rng, -2.4, 2.4) * s, (4.5 + range(rng, 0, 3)) * s, z + range(rng, -2.4, 2.4) * s, rng() * 6, r, r * 0.75, r);
    batch.add('foliage', CANOPY, at, { color: pick(rng, LEAF_TONES) });
  }
}
