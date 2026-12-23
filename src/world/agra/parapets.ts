// The edge of a roof terrace. Low enough to step over everywhere (climbers mantle across it), in four habits so that a
// row of houses does not share one outline: merlons, a pierced screen, a plain coping with finials, or bare broken brick.
import { Color } from 'three';
import { place, type Batcher } from '../batch';
import { pick, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_SPHERE, merlonGeometry } from '../shapes';
import type { House } from './types';

const MERLON = merlonGeometry().translate(0, 0, -0.5);
const T = 0.2;

type Style = 'merlon' | 'screen' | 'coping' | 'broken';
const STYLES: Record<House['style'], readonly Style[]> = {
  sandstone: ['merlon', 'screen'], plaster: ['coping', 'screen', 'merlon', 'coping'], brick: ['broken', 'coping', 'broken'],
};

export function drawParapet(batch: Batcher, h: House, trim: Color, rng: Rng): void {
  const style = pick(rng, STYLES[h.style]);
  const runs: Array<[x: number, z: number, length: number, alongX: boolean]> = [
    [h.x, h.z - h.d / 2 + T / 2, h.w, true], [h.x, h.z + h.d / 2 - T / 2, h.w, true],
    [h.x - h.w / 2 + T / 2, h.z, h.d, false], [h.x + h.w / 2 - T / 2, h.z, h.d, false],
  ];
  for (const [x, z, length, alongX] of runs) {
    const box = (u: number, y: number, len: number, height: number, depth: number, key: 'sandstone' | 'brick' | 'jali' = 'sandstone', color = trim): void => {
      const [px, pz] = alongX ? [x + u, z] : [x, z + u];
      batch.add(key, UNIT_BOX, place(px, h.h + y, pz, 0, alongX ? len : depth, height, alongX ? depth : len), { color, worldUV: key !== 'jali' });
    };
    if (style === 'broken') {
      for (let u = -length / 2; u < length / 2 - 0.3;) {
        const len = Math.min(range(rng, 0.8, 2.4), length / 2 - u);
        if (rng() < 0.85) box(u + len / 2, 0, len, range(rng, 0.12, 0.34), T, 'brick', new Color('#efdccc'));
        u += len;
      }
      continue;
    }
    box(0, 0, length + 0.06, style === 'screen' ? 0.08 : 0.2, T + 0.06);
    if (style === 'merlon') {
      const count = Math.floor(length / 0.5);
      for (let i = 0; i < count; i++) {
        const u = -length / 2 + (length / count) * (i + 0.5);
        const [px, pz] = alongX ? [x + u, z] : [x, z + u];
        batch.add('sandstone', MERLON, place(px, h.h + 0.2, pz, alongX ? 0 : Math.PI / 2, 0.34, 0.26, 0.1), { color: trim, worldUV: true });
      }
    } else if (style === 'screen') {
      const count = Math.max(2, Math.round(length / 1.8));
      box(0, 0.36, length, 0.06, T * 0.7);
      for (let i = 0; i <= count; i++) box(-length / 2 + (length * i) / count, 0.08, 0.14, 0.38, T);
      box(0, 0.08, length, 0.28, 0.04, 'jali');
    } else {
      for (const u of [-length / 2 + 0.1, length / 2 - 0.1]) {
        const [px, pz] = alongX ? [x + u, z] : [x, z + u];
        batch.add('sandstone', UNIT_SPHERE, place(px, h.h + 0.3, pz, 0, 0.26, 0.34, 0.26), { color: trim });
      }
    }
  }
}
