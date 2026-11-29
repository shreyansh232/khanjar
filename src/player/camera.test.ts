import { Box3, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA, clampPitch, firstHitDistance, smoothing } from './camera';

describe('camera helpers', () => {
  it('clamps pitch', () => {
    expect(clampPitch(5)).toBe(CAMERA.maxPitch);
    expect(clampPitch(-5)).toBe(CAMERA.minPitch);
    expect(clampPitch(0.2)).toBe(0.2);
  });

  it('smoothing is frame-rate independent', () => {
    const twoHalfSteps = 1 - (1 - smoothing(5, 0.05)) ** 2;
    expect(twoHalfSteps).toBeCloseTo(smoothing(5, 0.1));
  });

  it('finds the first wall behind the player', () => {
    const wall = { box: new Box3(new Vector3(-1, 0, -3), new Vector3(1, 5, -2)), climbable: true };
    const ray = new Ray(new Vector3(0, 1.5, 0), new Vector3(0, 0, -1));
    expect(firstHitDistance(ray, [wall], 10)).toBeCloseTo(2);
    expect(firstHitDistance(ray, [wall], 1.5)).toBe(1.5);
  });

  it('ignores a box the ray starts inside', () => {
    const around = { box: new Box3(new Vector3(-1, 0, -1), new Vector3(1, 5, 1)), climbable: false };
    const ray = new Ray(new Vector3(0, 1.5, 0), new Vector3(0, 0, -1));
    expect(firstHitDistance(ray, [around], 10)).toBe(10);
  });
});
