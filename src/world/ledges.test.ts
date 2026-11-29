import { describe, expect, it } from 'vitest';
import { GROUND_STOREY, LEDGE_FACES, ledgeFaceOf, spanAt, uOf } from './ledges';

describe('LEDGE_FACES', () => {
  it('makes street facades climbable from the sunshade up to the cornice', () => {
    const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
    expect(face.kind).toBe('street');
    expect(face.rows[0].y).toBe(GROUND_STOREY);
    expect(face.rows.at(-1)!.y).toBeCloseTo(7 - 0.12);
    for (let i = 1; i < face.rows.length; i++) expect(face.rows[i].y - face.rows[i - 1].y).toBeLessThanOrEqual(1.55);
  });

  it('leaves alley and outer walls unclimbable', () => {
    expect(ledgeFaceOf('b11', { x: -1, z: 0 })).toBeNull();
    expect(LEDGE_FACES.every((f) => f.kind === 'street' || f.kind === 'lane')).toBe(true);
  });

  it('breaks the bands around the balcony', () => {
    const face = LEDGE_FACES.find((f) => f.balconyU !== null)!;
    const sill = face.rows[1];
    expect(sill.spans.length).toBeGreaterThan(1);
    expect(spanAt(sill, face.balconyU!)).toBe(-1);
    expect(spanAt(face.rows[0], face.balconyU!)).toBe(0);
  });

  it('measures positions along the wall', () => {
    const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
    expect(uOf(face, { x: -3.7, z: -20 })).toBeCloseTo(0);
  });
});
