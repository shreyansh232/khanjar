import { describe, expect, it } from 'vitest';
import { RAMPART, TOWERS } from './fortLayout';
import { CLIMBER, SHELF_TOP, bodyIntervals, bodyOutOf, climbU, maxGap, type LedgeRow } from './ledgeRows';
import { GROUND_STOREY, LEDGE_FACES, facePoint, ledgeFaceOf, spanAt, uOf } from './ledges';

describe('LEDGE_FACES', () => {
  it('makes street facades climbable from the sunshade up to the cornice', () => {
    const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
    expect(face.kind).toBe('street');
    expect(face.rows[0].y).toBe(GROUND_STOREY);
    expect(face.rows.at(-1)!.y).toBeCloseTo(7 - 0.12);
  });

  it('leaves alley and outer walls unclimbable', () => {
    expect(ledgeFaceOf('b11', { x: -1, z: 0 })).toBeNull();
    expect(LEDGE_FACES.every((f) => f.kind === 'street' || f.kind === 'lane')).toBe(true);
  });

  it('breaks the upper rows around the balcony but not the sunshade', () => {
    const face = LEDGE_FACES.find((f) => f.balconyU !== null)!;
    expect(spanAt(face.rows[1], face.balconyU!)).toBe(-1);
    expect(spanAt(face.rows[0], face.balconyU!)).toBe(0);
  });

  it('has no handholds where the gallery is built against the west wing', () => {
    const face = ledgeFaceOf('fp-west.e', { x: 1, z: 0 })!;
    for (const row of face.rows) {
      expect(spanAt(row, uOf(face, { x: -155, z: 12.5 }))).toBe(-1);
      expect(spanAt(row, uOf(face, { x: -155, z: 10 }))).toBeGreaterThanOrEqual(0);
    }
  });

  it('measures positions along the wall', () => {
    const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
    expect(uOf(face, { x: -3.7, z: -20 })).toBeCloseTo(0);
  });
});

/** Every row-to-row step has a span-to-span route; rows are within reach of each other. */
function reachesRoof(rows: readonly LedgeRow[]): boolean {
  let frontier = bodyIntervals(rows[0]);
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].y - rows[i - 1].y > maxGap(rows[i - 1], rows[i]) + 1e-6) return false;
    const next = bodyIntervals(rows[i]);
    // A span of the next row is reachable from a span of this one when they overlap (the climber shimmies there first).
    frontier = next.filter(([c, d]) => frontier.some(([a, b]) => Math.min(b, d) >= Math.max(a, c)));
    if (frontier.length === 0) return false;
  }
  return true;
}

describe('every climbable facade leads to the roof', () => {
  it.each(LEDGE_FACES.map((f) => [`${f.buildingId} ${f.normal.x},${f.normal.z}`, f] as const))('%s', (_name, face) => {
    expect(reachesRoof(face.rows)).toBe(true);
    // The climber can reach each row from the one below at some u (climbU finds the spot, shimmying round gaps).
    const mid = bodyIntervals(face.rows[0])[0][0];
    let u: number | null = mid;
    for (let i = 0; i + 1 < face.rows.length && u !== null; i++) u = climbU(face.rows[i], face.rows[i + 1], u);
    expect(u !== null || bodyIntervals(face.rows[0]).length > 1).toBe(true);
  });
});

describe('the body never clips a deeper ledge', () => {
  it.each(LEDGE_FACES.map((f) => [`${f.buildingId} ${f.normal.x},${f.normal.z}`, f] as const))('%s', (_name, face) => {
    for (const row of face.rows) {
      const torsoFront = bodyOutOf(row) - CLIMBER.torso;
      for (const other of face.rows) {
        const insideBody = other.y > row.feet + 0.1 && other.y < row.feet + CLIMBER.standingHeight;
        if (other !== row && insideBody) expect(torsoFront).toBeGreaterThanOrEqual(other.out);
      }
    }
  });

  it('stands the climber on the sunshade for the first string course', () => {
    const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
    expect(face.rows[1].feet).toBeCloseTo(SHELF_TOP);
    expect(face.rows[1].y - face.rows[1].feet).toBeCloseTo(CLIMBER.hang);
  });
});

describe('a curtain wall that runs into a round tower', () => {
  it('has no handhold inside the stone of the tower', () => {
    const inside = LEDGE_FACES.flatMap((face) => face.rows.flatMap((row) => row.spans.flat()
      .map((u) => facePoint(face, u, row.y, row.out))
      .filter((p) => p.y <= RAMPART && TOWERS.some((t) => Math.hypot(p.x - t.x, p.z - t.z) < t.r - 0.01))
      .map((p) => `${face.buildingId} ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`)));
    expect(inside).toEqual([]);
  });
});
