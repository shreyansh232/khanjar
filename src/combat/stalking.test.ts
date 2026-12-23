import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../ai/geometry';
import { pace, Stalker } from './stalking';
import { ENEMY } from './tuning';

const DT = 1 / 30;
let seed = 3;
const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('pace', () => {
  it('gathers way and pulls up over several frames', () => {
    let speed = 0;
    for (let i = 0; i < 4; i++) speed = pace(speed, 3, DT);
    expect(speed).toBeGreaterThan(1);
    expect(speed).toBeLessThan(2);
    expect(pace(3, 0, DT)).toBeGreaterThan(1.5);
    expect(pace(2.9, 3, DT)).toBe(3);
  });
});

describe('Stalker', () => {
  it('drifts out of the player\'s front', () => {
    const s = new Stalker(rand);
    let bearing = 0.2;
    for (let t = 0; t < 1.4; t += DT) bearing = wrapAngle(bearing + wrapAngle(s.step(DT, bearing, 0, false).bearing - bearing) * DT * 2);
    expect(Math.abs(bearing)).toBeGreaterThan(ENEMY.flank * 0.8);
  });

  it('steps in to feint now and then and otherwise keeps his distance', () => {
    const s = new Stalker(rand);
    const radii = Array.from({ length: 600 }, () => s.step(DT, 2, 0, false).radius);
    expect(Math.min(...radii)).toBeLessThan(ENEMY.ringRadius - ENEMY.feintDepth * 0.9);
    expect(radii.filter((r) => r > ENEMY.ringRadius - 0.01).length).toBeGreaterThan(400);
  });

  it('hangs back when shaken', () => {
    expect(new Stalker(rand).step(DT, 0, 0, true).radius).toBe(ENEMY.shakenRadius);
  });
});
