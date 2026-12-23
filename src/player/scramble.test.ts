import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Scramble, SCRAMBLE } from './scramble';
import type { TopEdge } from './topEdge';
import { Track } from './track';

const DT = 1 / 60;
/** A roof `rise` up, its wall facing him at z = 0. */
const roof = (rise: number): TopEdge => ({
  grip: { x: 0, y: rise + 0.2, z: 0.1 }, normal: { x: 0, z: -1 }, hands: 0.2, landing: { x: 0, y: rise, z: 0.55 },
});

function climb(rise: number, { inAir = false, speed = 4.8, fall = 0, dt = DT } = {}) {
  const velocity = new Vector3(0, -fall, speed);
  const move = new Scramble({ from: { x: 0, y: 0, z: -0.7 }, velocity, inAir }, roof(rise), { x: 0, z: 4 });
  const steps: Array<ReturnType<Scramble['update']>> = [];
  while (!steps.at(-1)?.done && steps.length < 300) steps.push(structuredClone(move.update(dt)));
  return { steps, seconds: steps.length * dt, path: steps.map((s) => s.position!) };
}

describe('Scramble', () => {
  it.each([0.9, 1.4, 1.6])('takes a run %s m up in 0.7 to 0.95 s', (rise) => {
    const { seconds } = climb(rise);
    expect(seconds).toBeGreaterThan(0.7);
    expect(seconds).toBeLessThan(0.95);
  });

  it.each([0.5, 0.9, 1.4, 1.9])('ends on the top, %s m up, and still running', (rise) => {
    const { path } = climb(rise);
    const [before, last] = path.slice(-2);
    expect(last.y).toBeCloseTo(rise, 2);
    expect(last.z).toBeGreaterThanOrEqual(0.5);
    expect((last.z - before.z) / DT).toBeGreaterThan(2.5);
  });

  it('sets off from where he is, as fast as he comes', () => {
    const { path } = climb(1.4);
    expect((path[0].z + 0.7) / DT).toBeCloseTo(4.8, 0);
    expect(path[0].y).toBeCloseTo(0, 2);
  });

  it('never jerks him from one frame to the next', () => {
    for (const rise of [0.5, 0.9, 1.4, 1.6, 2.3]) {
      const { path } = climb(rise);
      for (let i = 1; i < path.length; i++) expect(Math.hypot(path[i].y - path[i - 1].y, path[i].z - path[i - 1].z)).toBeLessThan(0.12);
    }
  });

  it('holds both hands on the edge while he pulls, and lets go before he stands', () => {
    const { steps } = climb(1.4);
    const pulling = steps[Math.round(steps.length * 0.4)].limbs!;
    expect(pulling.share).toMatchObject({ handL: 1, handR: 1 });
    expect(pulling.handL!.x).toBeGreaterThan(pulling.handR!.x);
    expect(steps.at(-1)!.limbs!.share).toMatchObject({ handL: 0, handR: 0, footR: 0 });
  });

  it('strides up onto an edge too low for his hands', () => {
    const low = SCRAMBLE.handsFrom - 0.2 - 0.05;
    for (const { limbs } of climb(low).steps) expect(limbs!.share).toMatchObject({ handL: 0, handR: 0 });
    expect(climb(low, { inAir: true }).seconds).toBeLessThan(0.4);
  });

  it('ends in the same place on a slow machine', () => {
    expect(climb(1.4, { dt: 1 / 20 }).path.at(-1)!.y).toBeCloseTo(1.4, 2);
  });
});

describe('Track', () => {
  const track = new Track([[0, 0], [0.5, 1], [1, 1.2]], 20, 0);

  it('passes through its values without overshooting them', () => {
    expect(track.at(0.5)).toBeCloseTo(1);
    for (let t = 0; t <= 0.5; t += 0.02) expect(track.at(t)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('runs on past its end, or is held there', () => {
    const rising = new Track([[0, 0], [1, 1]], 1, 1);
    expect(rising.at(1.5)).toBeCloseTo(1.5);
    expect(rising.within(1.5)).toBeCloseTo(1);
    expect(rising.within(-1)).toBeCloseTo(0);
  });
});
