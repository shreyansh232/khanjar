// Every wall of the new city that shows handholds, tried in arithmetic: a climber needs ground to start from, room for
// his body in front of each row, and somewhere to stand once he is over the parapet. A row nobody can hang from is a lie.
import { describe, expect, it } from 'vitest';
import { CollisionWorld, type Collider } from '../../core/collision';
import { addLayoutColliders } from '../colliders';
import { bodyIntervals, bodyOutOf, CLIMBER } from '../ledgeRows';
import { ledgeFace, type LedgeFace } from '../ledgeFace';
import { DISTRICTS } from './districts';
import { agraClimbs } from './registry';

const world = new CollisionWorld();
addLayoutColliders(world);

const PITCH = 0.4;
/** A climber who only needs to stand or start is a little slimmer than one who walks. */
const SLIM = 0.25;

function taken(near: readonly Collider[], x: number, z: number, half: number, y0: number, y1: number): boolean {
  return near.some(({ box }) => box.max.x > x - half && box.min.x < x + half && box.max.z > z - half && box.min.z < z + half && box.max.y > y0 && box.min.y < y1);
}

/** Share of a face's width from which the whole climb works, ground to roof, and the rows nobody can use at all. */
function tryFace(f: LedgeFace): { share: number; deadRows: number[] } {
  const [hx, hz] = [Math.abs(f.along.x) * f.width / 2 + 2, Math.abs(f.along.z) * f.width / 2 + 2];
  const near = world.colliders.filter(({ box }) => box.max.x > f.origin.x - hx && box.min.x < f.origin.x + hx && box.max.z > f.origin.z - hz && box.min.z < f.origin.z + hz);
  const at = (u: number, out: number): [number, number] => [f.origin.x + f.along.x * u + f.normal.x * out, f.origin.z + f.along.z * u + f.normal.z * out];
  const holds = (row: LedgeFace['rows'][number], u: number): boolean => bodyIntervals(row).some(([a, b]) => u >= a && u <= b)
    && !taken(near, ...at(u, bodyOutOf(row)), CLIMBER.torso, row.feet + 0.25, row.feet + CLIMBER.standingHeight);
  let [good, tried] = [0, 0];
  const live = new Set<number>();
  for (let u = -f.width / 2 + 0.35; u <= f.width / 2 - 0.35; u += PITCH) {
    tried++;
    const free = f.rows.map((row) => holds(row, u));
    free.forEach((ok, i) => ok && live.add(i));
    const start = !taken(near, ...at(u, 0.8), SLIM, 2.62, 3.2);
    const [x, z] = at(u, -0.55);
    const stand = !taken(near, x, z, SLIM, f.top + 0.45, f.top + 1.7);
    if (start && stand && free.every(Boolean)) good++;
  }
  return { share: tried ? good / tried : 0, deadRows: f.rows.map((_, i) => i).filter((i) => !live.has(i)) };
}

describe('handholds of the new city', () => {
  const faces = agraClimbs().map((c) => ledgeFace(c.spec, c.normal, c.width, c.kind));
  const where = (f: LedgeFace): string => {
    const d = DISTRICTS.find(({ area }) => f.origin.x >= area[0] && f.origin.x <= area[2] && f.origin.z >= area[1] && f.origin.z <= area[3]);
    return `${d?.id ?? 'between'}: ${f.buildingId} facing ${f.normal.x},${f.normal.z} at ${f.origin.x.toFixed(1)}, ${f.origin.z.toFixed(1)}`;
  };

  it('lead all the way up, on a fair part of every face', () => {
    const poor = faces.map((f) => ({ f, ...tryFace(f) })).filter(({ share }) => share < 0.3).map(({ f, share }) => `${where(f)} (${Math.round(share * 100)} %)`);
    expect(poor).toEqual([]);
  });

  it('leave no row that cannot be hung from', () => {
    const dead = faces.map((f) => ({ f, ...tryFace(f) })).filter(({ deadRows }) => deadRows.length > 0).map(({ f, deadRows }) => `${where(f)} rows ${deadRows.join(',')}`);
    expect(dead).toEqual([]);
  });
});
