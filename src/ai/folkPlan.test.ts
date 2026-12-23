import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { addLayoutColliders } from '../world/colliders';
import { DISTRICTS } from '../world/agra/districts';
import type { Vec2 } from '../world/layout';
import { FOLK_TUNING } from './districtFolk';
import { planFolk } from './folkPlan';

const plans = planFolk(1631);
const world = new CollisionWorld();
addLayoutColliders(world);
const SHOULDER = 0.2;
const STEP = 0.45;

/** What a walker at (x, z) would push through, or stand above or below. */
function obstruction([x, z]: Vec2, level = 0): string | null {
  for (const { box, tag } of world.colliders) {
    if (x < box.min.x - SHOULDER || x > box.max.x + SHOULDER || z < box.min.z - SHOULDER || z > box.max.z + SHOULDER) continue;
    if (box.max.y > level + STEP && box.min.y < level + 1.7) return tag ?? 'something';
  }
  return null;
}

const along = (points: readonly Vec2[], every: number): Vec2[] => points.slice(1).flatMap(([bx, bz], i) => {
  const [ax, az] = points[i];
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / every));
  return Array.from({ length: n + 1 }, (_, k): Vec2 => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
});

describe('planFolk', () => {
  it('peoples every quarter that has lanes', () => {
    for (const d of DISTRICTS.filter((q) => q.paths.length > 0)) expect(plans.filter((p) => p.district === d.id).length, d.name).toBeGreaterThan(0);
  });

  it('is the same on every load and dresses everyone differently', () => {
    expect(planFolk(1631)).toEqual(plans);
    const seeds = plans.flatMap((p) => (p.kind === 'walk' ? p.party.members : p.places).map((m) => m.seed));
    expect(new Set(seeds).size).toBe(seeds.length);
  });

  it('never asks for a group larger than the company', () => {
    for (const p of plans) expect((p.kind === 'walk' ? p.party.members : p.places).length).toBeLessThan(FOLK_TUNING.company / 2);
  });
});

describe.each(DISTRICTS.filter((d) => d.paths.length > 0))('$name', (d) => {
  it('has lanes a party can walk without passing through anything', () => {
    const blocked = d.paths.flatMap((path) => along(path, 0.5)).flatMap((p) => {
      const what = obstruction(p);
      return what ? [`${p[0].toFixed(1)}, ${p[1].toFixed(1)}: ${what}`] : [];
    });
    expect(blocked.join('; ')).toBe('');
  });

  it('has room for everyone who stands about', () => {
    const blocked = plans.flatMap((p) => (p.kind === 'stand' && p.district === d.id ? p.places : [])).flatMap(({ x, z, level = 0 }) => {
      const what = obstruction([x, z], level) ?? (Math.abs(world.groundAt(x, z, level + STEP, 0.1) - level) > STEP ? 'no floor' : null);
      return what ? [`${x.toFixed(1)}, ${z.toFixed(1)}: ${what}`] : [];
    });
    expect(blocked.join('; ')).toBe('');
  });
});

describe.each(DISTRICTS.filter((d) => d.rounds.length > 0))('The watch: $name', (d) => {
  it('walks its beats on firm ground with nothing in the way', () => {
    const wrong = d.rounds.flatMap(({ points, level }) => along(points, 0.5).flatMap(([x, z]) => {
      const what = obstruction([x, z], level) ?? (Math.abs(world.groundAt(x, z, level + STEP, 0.1) - level) > STEP ? 'no floor' : null);
      return what ? [`${x.toFixed(1)}, ${z.toFixed(1)}: ${what}`] : [];
    }));
    expect(wrong.join('; ')).toBe('');
  });
});
