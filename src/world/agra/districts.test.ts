import { describe, expect, it } from 'vitest';
import { BUILDINGS, type BuildingSpec } from '../layout';
import { FORT_BOUNDS } from '../fortLayout';
import { DISTRICTS } from './districts';
import { LOFTY } from './edgeLine';
import { haveliHouses } from './haveli';
import { inland } from './river';
import { MANSION, MOSQUE, OLD_GATE } from './sites';
import { footprint, type Rect } from './types';

const overlap = (a: Rect, b: Rect): boolean => a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;
const gap = (a: Rect, b: Rect): number => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
const inside = ([x, z]: readonly [number, number], r: Rect): boolean => x > r[0] && x < r[2] && z > r[1] && z < r[3];

const FIXED: readonly Rect[] = [
  ...BUILDINGS.map(footprint),
  [FORT_BOUNDS.west, FORT_BOUNDS.south - 3, FORT_BOUNDS.east + 3, FORT_BOUNDS.north + 3],
  MOSQUE, MANSION, ...LOFTY.map(footprint),
  [OLD_GATE.x - 9.5, OLD_GATE.z - 2.5, OLD_GATE.x + 9.5, OLD_GATE.z + 2.5],
];

describe.each(DISTRICTS.filter((d) => d.houses.length > 0))('$name', (d) => {
  const houses: BuildingSpec[] = [...d.houses, ...d.havelis.flatMap(haveliHouses)];

  it('puts no house on another, on the old town or in the river', () => {
    houses.forEach((h, i) => {
      const f = footprint(h);
      for (const o of houses.slice(i + 1)) expect(overlap(f, footprint(o)), `${h.id} / ${o.id}`).toBe(false);
      for (const r of FIXED) expect(overlap(f, r), `${h.id} / ${r}`).toBe(false);
      expect(inland(f[0], f[1])).toBeGreaterThan(9);
    });
  });

  it('leaves no gap between houses that a body would stick in', () => {
    houses.forEach((h, i) => {
      for (const o of [...houses.slice(i + 1), ...BUILDINGS, ...LOFTY]) {
        const g = gap(footprint(h), footprint(o));
        expect(g < 1e-6 || g >= 1.45, `${h.id} / ${o.id}: ${g.toFixed(2)} m`).toBe(true);
      }
    });
  });

  it('keeps its paths and gatherings clear of walls', () => {
    const blocked = (p: readonly [number, number]): string | undefined => houses.find((h) => inside(p, footprint(h)))?.id;
    for (const path of d.paths) {
      for (let i = 1; i < path.length; i++) {
        for (let t = 0; t <= 1; t += 0.05) {
          const p = [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t] as const;
          expect(blocked(p), `path at ${p.map((v) => v.toFixed(1))}`).toBeUndefined();
        }
      }
    }
    for (const g of d.gatherings) expect(blocked(g.at), `gathering at ${g.at}`).toBeUndefined();
  });
});
