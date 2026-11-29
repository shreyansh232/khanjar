import { Box3, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA, clampPitch, firstHitDistance, keepInFront, smoothing } from './camera';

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

describe('keepInFront', () => {
  const wall = { x: 0, z: 0, nx: 1, nz: 0, clearance: 1.3 };
  it('pushes a camera inside the facade relief out to the clearance', () => {
    const p = new Vector3(0.4, 5, 2);
    keepInFront(p, wall);
    expect(p.x).toBeCloseTo(1.3);
    expect(p.z).toBe(2);
  });
  it('leaves a camera already clear alone', () => {
    const p = new Vector3(3, 5, 0);
    keepInFront(p, wall);
    expect(p.x).toBe(3);
  });
});
