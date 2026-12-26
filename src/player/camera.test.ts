import { Box3, PerspectiveCamera, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA, SpringArmCamera, clampPitch, firstHitDistance, keepInFront } from './camera';
import { smoothing } from './locomotion';
import { LensPath } from './lensPath';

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

  it('goes no further out than there is room for', () => {
    const p = new Vector3(0.1, 1, 0);
    keepInFront(p, { x: 0, z: 0, nx: 1, nz: 0, clearance: 1.6 }, 0.4);
    expect(p.x).toBeCloseTo(0.5);
  });

  it('does not push the lens into a gallery that runs along the climbed wall', () => {
    const slab = { box: new Box3(new Vector3(0.6, 3, -10), new Vector3(8, 3.5, 10)), climbable: false };
    const path = new LensPath([slab], null);
    const wall = { x: 0, z: 0, nx: 1, nz: 0, clearance: 1.6 };
    path.gather(new Vector3(0.3, 3.2, 0), 8, new Vector3(0.3, 1.7, 0), new Vector3(), wall);
    expect(path.standClear(new Vector3(0.2, 3.2, 2)).x).toBeLessThan(0.6);
    expect(path.standClear(new Vector3(0.2, 5, 2)).x).toBeCloseTo(1.6);
  });
});

describe('SpringArmCamera in tight spaces', () => {
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    ({ box: new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)), climbable: false });
  const settle = (cam: SpringArmCamera, at: Vector3): void => {
    cam.snap(at);
    for (let i = 0; i < 90; i++) cam.update(1 / 60, { feet: at, running: false });
  };

  it('never puts the lens inside a wall, and keeps the head in view past a corner', () => {
    // Behind the player (yaw 0 looks toward +z, the arm goes toward -z) a wall at z = -2 and a ceiling at y = 3.
    const walls = [box(-5, 0, -3, 5, 6, -2), box(-5, 3, -3, 5, 4, 8)];
    const three = new PerspectiveCamera();
    const cam = new SpringArmCamera(three, walls, 0);
    settle(cam, new Vector3(0, 0, 0));
    expect(walls.some((w) => w.box.containsPoint(three.position))).toBe(false);
    expect(three.position.distanceTo(new Vector3(0, CAMERA.pivotHeight, 0))).toBeGreaterThanOrEqual(CAMERA.minDistance - 1e-6);
  });

  it('goes over the shoulder it can: a wall hard on the right moves the camera to the left', () => {
    const three = new PerspectiveCamera();
    const cam = new SpringArmCamera(three, [box(0.2, 0, -5, 3, 4, 5)], 0);
    settle(cam, new Vector3(0, 0, 0));
    expect(three.position.x).toBeLessThan(0);
  });

  it('slides along a ceiling right over his head instead of closing in on it', () => {
    const three = new PerspectiveCamera();
    const cam = new SpringArmCamera(three, [box(-9, 1.8, -9, 9, 3, 9)], 0);
    settle(cam, new Vector3());
    expect(Math.hypot(three.position.x, three.position.z)).toBeGreaterThan(3);
    expect(three.position.y).toBeLessThan(1.8);
  });

  it('frames the man, not the point that trails above him, while he falls', () => {
    const three = new PerspectiveCamera(60, 16 / 9);
    const cam = new SpringArmCamera(three, [], 0);
    const feet = new Vector3(0, 20, 0);
    settle(cam, feet);
    for (let speed = 0; feet.y > 2; speed += 22 / 60) cam.update(1 / 60, { feet: feet.setY(feet.y - speed / 60), running: false });
    three.updateMatrixWorld();
    for (const height of [1, 1.6]) expect(Math.abs(new Vector3(0, feet.y + height, 0).project(three).y)).toBeLessThan(0.9);
  });

  it('hides the model only when the lens is squeezed right against the head', () => {
    const open = new SpringArmCamera(new PerspectiveCamera(), [], 0);
    settle(open, new Vector3());
    expect(open.tooClose).toBe(false);
    // A cell barely wider than the player: nowhere for the arm to swing to.
    const cell = [box(-3, 0, -0.6, 3, 5, -0.2), box(-3, 0, 0.2, 3, 5, 0.6), box(-0.6, 0, -3, -0.2, 5, 3), box(0.2, 0, -3, 0.6, 5, 3), box(-3, 2.2, -3, 3, 5, 3)];
    const boxedIn = new SpringArmCamera(new PerspectiveCamera(), cell, 0);
    settle(boxedIn, new Vector3());
    expect(boxedIn.tooClose).toBe(true);
  });
});

describe('SpringArmCamera glancing', () => {
  const still = new Vector3();
  const high = new Vector3(-8, 7, 8);
  const run = (cam: SpringArmCamera, seconds: number): void => {
    for (let i = 0; i < seconds * 60; i++) cam.update(1 / 60, { feet: still, running: false });
  };
  const looking = () => {
    const three = new PerspectiveCamera(60, 16 / 9);
    const cam = new SpringArmCamera(three, [], 0);
    cam.snap(still);
    /** Where the thing glanced at falls in the picture: -1..1 from the middle each way. */
    const seen = () => {
      three.updateMatrixWorld();
      return high.clone().setY(high.y + CAMERA.chest).project(three);
    };
    return { three, cam, seen };
  };

  it('brings a thing high up into the picture, then comes back, and never turns the keys', () => {
    const { cam, seen } = looking();
    expect(Math.abs(seen().y)).toBeGreaterThan(1);
    cam.glance(1.2, high);
    run(cam, 1);
    expect(Math.abs(seen().x)).toBeLessThan(0.2);
    expect(Math.abs(seen().y)).toBeLessThan(0.5);
    expect(cam.yaw).toBe(0);
    run(cam, 2);
    expect(Math.abs(seen().y)).toBeGreaterThan(1);
  });

  it('gives way to the mouse at once', () => {
    const { cam, seen } = looking();
    cam.glance(1.2, high);
    run(cam, 0.6);
    const nudge = { mouseDelta: () => ({ x: 1, y: 0 }) } as unknown as Parameters<SpringArmCamera['look']>[0];
    cam.look(nudge, 1 / 60);
    run(cam, 0.2);
    expect(Math.abs(seen().y)).toBeGreaterThan(1);
  });
});
