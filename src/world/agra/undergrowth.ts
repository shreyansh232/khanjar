// What grows where nobody treads: reeds at the waterline, dry grass at the foot of garden walls, round trees and along
// the field paths. Knee high, never solid, and not drawn from afar (plants.ts sees to that).
import type { Vec2 } from '../layout';
import { createRng, range, type Rng } from '../rand';
import { EDGE_RUNS } from './edgeLine';
import { bankX } from './river';
import { NEAR_BANK } from './sites';
import type { TreeSpec } from './trees';
import { OUTWARD } from './types';
import { FIELD_PATHS } from './westside';

/** Reaches of the near bank, south to north, that no boat, landing or bather keeps clear. */
const REED_BEDS: readonly Vec2[] = [[-120, -100], [-94, -82], [-46, -39], [-30, -26], [22, 45]];

export function undergrowth(trees: readonly TreeSpec[]): TreeSpec[] {
  const rng = createRng(1764);
  return [...reeds(rng), ...wallFoot(rng), ...roundTrees(trees, rng), ...pathSides(rng)];
}

const tuft = (x: number, z: number, rng: Rng, tall = 0.42): TreeSpec => ({ species: 'grass', x, z, h: tall * range(rng, 0.5, 1.1), girth: range(rng, 1.3, 2.2) });

function reeds(rng: Rng): TreeSpec[] {
  return REED_BEDS.flatMap(([from, to]) => Array.from({ length: Math.round((to - from) * 3.2) }, (): TreeSpec => {
    const z = range(rng, from, to);
    return { species: 'reed', x: bankX(NEAR_BANK, z) + range(rng, -1.7, 0.7), z, y: 0.1, h: range(rng, 1.1, 2.1) };
  }));
}

function wallFoot(rng: Rng): TreeSpec[] {
  return EDGE_RUNS.flatMap(([side, runs]) => runs.flatMap((r) => Array.from({ length: Math.round((r.to - r.from) * (r.deep ? 0.9 : 2)) }, () => {
    const u = range(rng, r.from + 0.2, r.to - 0.2);
    const n = OUTWARD[side];
    const line = r.at - (n.x + n.z) * range(rng, 0.15, 0.7);
    return n.x !== 0 ? tuft(line, u, rng) : tuft(u, line, rng);
  })));
}

function roundTrees(trees: readonly TreeSpec[], rng: Rng): TreeSpec[] {
  return trees.filter((t) => t.h > 5 && !t.y).flatMap((t) => Array.from({ length: 5 }, () => {
    const [a, r] = [rng() * Math.PI * 2, range(rng, 0.4, 1.5)];
    return tuft(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, rng, 0.32);
  }));
}

function pathSides(rng: Rng): TreeSpec[] {
  return FIELD_PATHS.flatMap((path) => path.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = path[i];
    const length = Math.hypot(bx - ax, bz - az);
    return Array.from({ length: Math.round(length * 1.6) }, () => {
      const [t, side] = [rng(), (rng() < 0.5 ? -1 : 1) * range(rng, 1, 1.6)];
      return tuft(ax + (bx - ax) * t - ((bz - az) / length) * side, az + (bz - az) * t + ((bx - ax) / length) * side, rng, 0.5);
    });
  }));
}
