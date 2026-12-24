import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyOutOf } from '../world/ledgeRows';
import { ledgeFaceOf, uOf } from '../world/ledges';
import { FootPlant, STANCE, footHold, torsoTargets } from './climbPose';
import { bodyPoint, outAt, poseAt } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const feetAt = (row: number, u = 0) => bodyPoint(face, poseAt(row, u));

describe('torsoTargets', () => {
  it('sits the hips back and leans the chest toward the wall', () => {
    const feet = feetAt(3);
    const { pelvis, chest } = torsoTargets(face, feet, 0);
    expect(outAt(face, pelvis)).toBeGreaterThan(outAt(face, feet));
    expect(outAt(face, chest)).toBeLessThan(outAt(face, pelvis));
    expect(chest.y).toBeGreaterThan(pelvis.y);
  });

  it('stretches long (little lean) when swung out beyond the chhajja', () => {
    const lean = (row: number) => {
      const feet = feetAt(row);
      const { pelvis, chest } = torsoTargets(face, feet, 0);
      return (outAt(face, pelvis) - outAt(face, chest)) / (chest.y - pelvis.y);
    };
    expect(lean(0)).toBeLessThan(lean(3));
    expect(bodyOutOf(face.rows[0])).toBeGreaterThan(STANCE.freeFrom);
  });
});

describe('footHold', () => {
  it('plants one sole higher than the other, both on the stone, hanging from a string course', () => {
    const feet = feetAt(3);
    const left = footHold(face, feet, 0, -1);
    const right = footHold(face, feet, 0, 1);
    expect(right.y).toBeGreaterThan(left.y);
    for (const p of [left, right]) expect(outAt(face, p)).toBeLessThan(STANCE.footOut + 0.05);
  });

  it('lets the legs hang below the hips when swung out off the chhajja', () => {
    const feet = feetAt(0);
    const hips = torsoTargets(face, feet, 0).pelvis;
    expect(footHold(face, feet, 0, 1).y).toBeLessThan(hips.y - 0.6);
  });
});

describe('FootPlant', () => {
  const rise = (plant: FootPlant, from: Vector3, to: Vector3, seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      const feet = from.clone().lerp(to, Math.min(1, t / seconds));
      plant.update(face, feet, uOf(face, feet), 1 / 60);
    }
  };

  it('keeps both soles planted while the body stays put', () => {
    const feet = feetAt(3);
    const plant = new FootPlant(face, feet, 0);
    const first = plant.update(face, feet, 0, 1 / 60);
    const later = plant.update(face, feet, 0, 1);
    expect(later.L.distanceTo(first.L)).toBeLessThan(1e-6);
    expect(later.R.distanceTo(first.R)).toBeLessThan(1e-6);
  });

  it('steps the feet up one at a time as the body rises', () => {
    const from = feetAt(2);
    const to = feetAt(3);
    const plant = new FootPlant(face, from, 0);
    let both = 0;
    const start = plant.update(face, from, 0, 1 / 60);
    let last = start;
    for (let t = 0; t < 0.8; t += 1 / 60) {
      const feet = from.clone().lerp(to, t / 0.8);
      const now = plant.update(face, feet, 0, 1 / 60);
      if (now.L.distanceTo(last.L) > 1e-4 && now.R.distanceTo(last.R) > 1e-4) both++;
      last = now;
    }
    expect(both).toBe(0);
    rise(plant, to, to, 0.5);
    const end = plant.update(face, to, 0, 1 / 60);
    expect(end.L.y).toBeGreaterThan(start.L.y + 0.5);
    expect(end.R.y).toBeGreaterThan(start.R.y + 0.5);
  });

  it('rides a foot up with him to a hold far above, never past his hips', () => {
    const [from, to] = [feetAt(0), feetAt(2)];
    const plant = new FootPlant(face, from, 0);
    for (let t = 0; t < 1.2; t += 1 / 60) {
      const feet = from.clone().lerp(to, Math.min(1, Math.max(0, t - 0.5) / 0.6));
      const { L, R } = plant.update(face, feet, 0, 1 / 60, to);
      expect(Math.max(L.y, R.y), `at ${t.toFixed(2)}`).toBeLessThan(feet.y + STANCE.footMax + 1e-6);
    }
  });

  it('takes a foot along that he would leave over his hips, coming down fast', () => {
    const [from, to] = [feetAt(3), feetAt(0)];
    const plant = new FootPlant(face, from, 0);
    for (let t = 0; t < 0.8; t += 1 / 60) {
      const feet = from.clone().lerp(to, t / 0.8);
      const { L, R } = plant.update(face, feet, 0, 1 / 60, to);
      expect(Math.max(L.y, R.y)).toBeLessThan(feet.y + STANCE.pelvisUp + 0.25);
    }
  });

  it('sets out from where a foot stood last, not from its next hold', () => {
    const feet = feetAt(2);
    const plant = new FootPlant(face, feet, 0);
    const stood = plant.soles.R.setY(feet.y + 1.2);
    plant.stand(1, stood);
    const steps = Array.from({ length: 30 }, () => plant.update(face, feet, 0, 1 / 60).R);
    expect(steps[0].distanceTo(stood)).toBeLessThan(0.12);
    steps.slice(1).forEach((at, i) => expect(at.distanceTo(steps[i])).toBeLessThan(0.12));
    expect(steps[29].y).toBeLessThan(feet.y + STANCE.footHigh + 0.01);
  });

  it('lifts a foot off gently and sets it down gently', () => {
    const feet = feetAt(2);
    const plant = new FootPlant(face, feet, 0);
    plant.stand(1, plant.soles.R.setY(feet.y + 1.2));
    const heights = Array.from({ length: 20 }, () => plant.update(face, feet, 0, 1 / 60).R.y);
    const drops = heights.slice(1).map((y, i) => heights[i] - y);
    drops.slice(1).forEach((drop, i) => expect(Math.abs(drop - drops[i])).toBeLessThan(0.015));
    expect(Math.max(...drops)).toBeGreaterThan(0.03);
  });
});
