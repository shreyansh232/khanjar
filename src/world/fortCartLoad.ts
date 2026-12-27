// The one cart of war, set down against the magazine's north wall: the marble slab shoved half off, and under it the
// sacks that came in as salt, one of them open. It is as solid as a plain stack of sacks of the same size.
import { LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { place } from './batch';
import { colour, cs, type Kit } from './fortKit';
import { UNIT_BOX } from './shapes';

/** A full sack one metre across and high, standing on y = 0: broad at the foot, drawn in at the neck. */
const SACK = new LatheGeometry([[0, 0], [0.42, 0.01], [0.5, 0.25], [0.48, 0.65], [0.4, 0.9], [0.3, 1]].map(([r, y]) => new Vector2(r, y)), 12);
/** The rolled-back mouth of the open one, and what heaps up in a mouth, a metre across both. */
const LIP = new TorusGeometry(0.5, 0.11, 6, 14).rotateX(Math.PI / 2);
const HEAPED = new SphereGeometry(0.5, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2);

const JUTE = ['#c2a77a', '#b39668', '#cbb288'];
const POWDER = '#cfccc4';
const PALLET = 0.08;

/** The powder in the open sack, and the slab's bare west end, from the cart's middle. */
export const OPEN_SACK = { x: -0.72, y: 0.52, z: -0.24 } as const;
export const SLAB_EDGE = { x: -0.3, y: 0.8, z: -0.45 } as const;

/** [x, z, across, high] of the shut ones, from the cart's middle. */
const SHUT = [
  [-0.64, 0.24, 0.5, 0.58], [-0.1, -0.12, 0.54, 0.54], [0.02, 0.26, 0.5, 0.56], [0.55, -0.05, 0.6, 0.56], [0.92, 0.1, 0.5, 0.54],
] as const;

export function cartLoad(kit: Kit, x: number, z: number): void {
  kit.collide(cs(x, 0, z, 2.4, 0.8, 1.0), 'fort-sacks');
  kit.skin(cs(x, 0, z, 2.36, PALLET, 0.96), 'wood', '#b98f66');
  kit.deco((batch) => {
    SHUT.forEach(([dx, dz, across, high], i) => {
      const color = colour(JUTE[i % JUTE.length]);
      batch.add('cloth', SACK, place(x + dx, PALLET, z + dz, i, across, high, across), { color });
      batch.add('cloth', HEAPED, place(x + dx, PALLET + high - 0.01, z + dz, 0, across * 0.6, 0.12, across * 0.6), { color });
    });
    const [ox, oz] = [x + OPEN_SACK.x, z + OPEN_SACK.z];
    const mouth = OPEN_SACK.y - 0.03;
    batch.add('cloth', SACK, place(ox, PALLET, oz, 0, 0.56, mouth - PALLET, 0.56), { color: colour(JUTE[0]) });
    batch.add('cloth', LIP, place(ox, mouth, oz, 0, 0.4, 0.4, 0.4), { color: colour(JUTE[2]) });
    batch.add('plain', HEAPED, place(ox, mouth - 0.02, oz, 0, 0.36, 0.1, 0.36), { color: colour(POWDER) });
    // Spilt where it was slit.
    batch.add('plain', HEAPED, place(ox + 0.08, PALLET, oz - 0.3, 0.6, 0.3, 0.05, 0.18), { color: colour(POWDER) });
    batch.add('marble', UNIT_BOX, place(x + 0.39, 0.66, z, 0.06, 1.5, 0.14, 1.0), { color: colour('#efe9dc') });
  });
}
