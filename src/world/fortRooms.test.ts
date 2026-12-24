import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld, type Collider } from '../core/collision';
import { addLayoutColliders } from './colliders';
import { BLOCKS, STAIRS } from './fortBlocks';
import { DOOR, NORMALS, SIDES, sideTag, thickOf } from './fortBuild';
import { FORT_CLIMBS } from './fortClimbs';
import { FORT_BOUNDS, RAMPART } from './fortLayout';
import { fortKit } from './fortModel';
import { FORT_PLAN } from './fortPlan';
import { FORT_PATROLS } from './fortLayout';
import { Batcher } from './batch';
import { BUILDINGS } from './layout';
import { addRoofs } from './roofs';
import { ledgeFaceOf } from './ledges';

const BODY = { radius: 0.3, height: 1.75, step: 0.45 };
/** Mission-controlled blockers: opened by the mission, so walkability checks treat them as open. */
const OPENABLE = new Set(['fort-cell-door', 'fort-postern', 'fort-daftar-back']);

function world(): CollisionWorld {
  const w = new CollisionWorld();
  addLayoutColliders(w);
  return w;
}

/** The part of the fort and its surroundings the walk below covers: x -180..-50, z -40..40. */
const WALKED = new Box3(new Vector3(-181, BODY.step, -41), new Vector3(-49, BODY.height, 41));

/** Tags of the solids a standing body at (x, z) on the ground would overlap. */
function blockers(w: { colliders: readonly Collider[] }, x: number, z: number, open = true): string[] {
  return w.colliders
    .filter(({ box, tag }) =>
      !(open && tag && OPENABLE.has(tag)) && x + BODY.radius > box.min.x && x - BODY.radius < box.max.x
        && z + BODY.radius > box.min.z && z - BODY.radius < box.max.z && box.max.y > BODY.step && box.min.y < BODY.height)
    .map((c) => `${c.tag}@${c.box.min.x.toFixed(1)},${c.box.min.z.toFixed(1)}`);
}

const standable = (w: { colliders: readonly Collider[] }, x: number, z: number): boolean => blockers(w, x, z).length === 0;

/** Cells reachable on foot from (x0, z0) over a 0.5 m grid of the whole fort and its surroundings. */
function reachable(whole: CollisionWorld, from: [number, number]): Set<string> {
  const w = { colliders: whole.colliders.filter((c) => c.box.intersectsBox(WALKED)) };
  const key = (i: number, j: number) => `${i},${j}`;
  const seen = new Set<string>([key(Math.round(from[0] * 2), Math.round(from[1] * 2))]);
  const queue: Array<[number, number]> = [[Math.round(from[0] * 2), Math.round(from[1] * 2)]];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [i + di, j + dj];
      if (seen.has(key(a, b)) || a < -360 || a > -100 || b < -80 || b > 80) continue;
      if (!standable(w, a / 2, b / 2)) continue;
      seen.add(key(a, b));
      queue.push([a, b]);
    }
  }
  return seen;
}

const near = (set: Set<string>, x: number, z: number): boolean => set.has(`${Math.round(x * 2)},${Math.round(z * 2)}`);

describe('the fort buildings', () => {
  it('gives every door a clear, big enough opening', () => {
    expect(DOOR.w).toBeGreaterThanOrEqual(1.4);
    expect(DOOR.h).toBeGreaterThanOrEqual(2.4);
    const w = world();
    for (const b of BLOCKS) {
      for (const side of SIDES) {
        for (const d of b[side].doors ?? []) {
          if (d.y0) continue;
          const half = (d.w ?? DOOR.w) / 2 - 0.35;
          const n = NORMALS[side];
          const t = thickOf(b);
          const edge = n.x ? (n.x > 0 ? b.x1 : b.x0) : (n.z > 0 ? b.z1 : b.z0);
          const mid = edge - (n.x + n.z) * (b[side].wall ? t / 2 : 0);
          const centre = n.x ? [mid, d.at] : [d.at, mid];
          const probe = new Box3(
            new Vector3(centre[0] - (n.x ? t / 2 - 0.05 : half), 0.5, centre[1] - (n.z ? t / 2 - 0.05 : half)),
            new Vector3(centre[0] + (n.x ? t / 2 - 0.05 : half), DOOR.h - 0.2, centre[1] + (n.z ? t / 2 - 0.05 : half)),
          );
          const blocking = w.colliders.filter((c) => c.box.intersectsBox(probe) && !OPENABLE.has(c.tag ?? '')).map((c) => c.tag);
          expect(blocking, `${b.id} ${side} door at ${d.at}`).toEqual([]);
        }
      }
    }
  });

  it('can be climbed to every roof by its marked faces', () => {
    for (const b of BLOCKS) {
      const faces = SIDES.filter((s) => b[s].wall && b[s].climb);
      expect(faces.length, `${b.id} has a climbable side`).toBeGreaterThan(0);
      for (const s of faces) {
        const face = ledgeFaceOf(sideTag(b, s), NORMALS[s]);
        expect(face, `${b.id}.${s}`).not.toBeNull();
        expect(face!.top).toBe(b.h);
      }
    }
    expect(FORT_CLIMBS.length).toBeGreaterThan(15);
  });

  it('links every roof to the rampart or to a higher roof by steps', () => {
    const toWalk = STAIRS.filter((s) => s.top === RAMPART);
    for (const id of ['fg-guard', 'fg-cells', 'fg-mag', 'fg-bar', 'fg-stable', 'fp-daftar', 'fp-hall']) {
      const b = BLOCKS.find((x) => x.id === id)!;
      expect(toWalk.some((s) => s.base === b.h), id).toBe(true);
    }
    const w = world();
    for (const s of toWalk) {
      const top = s.dir === 'x' ? [s.to, (s.across[0] + s.across[1]) / 2] : [(s.across[0] + s.across[1]) / 2, s.to];
      const steppedUp = w.groundAt(top[0], top[1], s.top - 0.2, 0.1);
      expect(steppedUp, `stair at ${top}`).toBeCloseTo(s.top, 0);
    }
  });

  it('keeps every plan position standable and reachable on foot from the gate', () => {
    const w = world();
    const seen = reachable(w, [FORT_BOUNDS.east + 4, 0]);
    const spots: Array<[string, number, number]> = [
      ['desk', ...FORT_PLAN.daftar.desk], ['cell', ...FORT_PLAN.cells.inside[0]], ['culvert in', ...FORT_PLAN.culvert.to],
      ['culvert out', ...FORT_PLAN.culvert.from], ['postern inside', FORT_PLAN.postern.x, FORT_BOUNDS.north - 2],
      ['knife cache', FORT_PLAN.knifeCaches[0][0], FORT_PLAN.knifeCaches[0][2]], ['inner gate', -126, 0],
      ...FORT_PLAN.targetRoute.map((p, i): [string, number, number] => [`route ${i}`, p[0], p[1]]),
      ...FORT_PLAN.porterRoute.map((p, i): [string, number, number] => [`porter ${i}`, p[0], p[1]]),
      ...FORT_PLAN.safeExits.map((p, i): [string, number, number] => [`exit ${i}`, p[0], p[1]]),
    ];
    for (const [name, x, z] of spots) {
      expect(blockers(w, x, z), `${name} (${x}, ${z}) is free`).toEqual([]);
      expect(near(seen, x, z), `${name} (${x}, ${z}) is reachable`).toBe(true);
    }
  }, 30_000); // walks the whole fort step by step: seconds on a busy machine

  it('keeps every ground patrol leg clear of solids', () => {
    const w = world();
    const legs = [...FORT_PATROLS, ...FORT_PLAN.patrols].filter((p) => p.level === 0);
    for (const { points } of legs) {
      for (let i = 0; i < points.length - 1; i++) {
        const [a, b] = [points[i], points[i + 1]];
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
        for (let k = 0; k <= n; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / n;
          const z = a[1] + ((b[1] - a[1]) * k) / n;
          expect(blockers(w, x, z), `patrol leg ${a} to ${b} at ${x.toFixed(1)},${z.toFixed(1)}`).toEqual([]);
        }
      }
    }
  });

  it('gives the bazaar roof props colliders that stand on their roofs', () => {
    const w = world();
    addRoofs(new Batcher(), w);
    const props = w.colliders.filter((c) => c.tag?.startsWith('roof-'));
    expect(props.length).toBeGreaterThan(10);
    for (const p of props) {
      expect(p.climbable).toBe(false);
      expect(BUILDINGS.some((b) => Math.abs(b.h - p.box.min.y) < 1e-6), p.tag).toBe(true);
      expect(p.box.max.y - p.box.min.y).toBeLessThan(1.6);
    }
  });

  it('puts the culvert under the wall at crouch-free height', () => {
    const w = world();
    const z = FORT_BOUNDS.south + 2;
    expect(standable(w, FORT_PLAN.culvert.from[0], z)).toBe(true);
  });

  it('gives Mukund somewhere to run to: clear floor, walkable from his desk and from the fountain', () => {
    const w = world();
    const seen = reachable(w, [...FORT_PLAN.daftar.desk]);
    expect(near(seen, -143.5, 4), 'the fountain is walkable from the desk').toBe(true);
    expect(FORT_PLAN.targetRefuge.length).toBeGreaterThan(1);
    for (const [x, z] of FORT_PLAN.targetRefuge) {
      expect(blockers(w, x, z), `refuge (${x}, ${z}) is free`).toEqual([]);
      expect(near(seen, x, z), `refuge (${x}, ${z}) is reachable`).toBe(true);
    }
  }, 30_000); // walks the whole fort step by step: seconds on a busy machine

  it('draws what collides: every solid piece is a box in the kit', () => {
    const kit = fortKit();
    const solid = kit.pieces.filter((p) => p.hit !== 'none');
    expect(solid.length).toBeGreaterThan(300);
    for (const p of solid) for (let i = 0; i < 3; i++) expect(p.box[i + 3]).toBeGreaterThan(p.box[i]);
  });
});
