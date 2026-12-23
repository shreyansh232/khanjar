import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../../core/collision';
import { addLayoutColliders } from '../../world/colliders';
import { sampleCamera } from '../keyframes';
import { birdAt, flightKeys, SECONDS, SIGHTS } from './pigeonFlight';

/** What the letterbox leaves of the height of a 16:9 picture. */
const LETTERBOX = 0.78;
const WINGSPAN = 0.55;

const world = new CollisionWorld();
addLayoutColliders(world);
const keys = flightKeys();

function cameraAt(t: number): PerspectiveCamera {
  const { pos, look, fov } = sampleCamera(keys, t, 'linear');
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 500);
  camera.position.set(...(pos as [number, number, number]));
  camera.lookAt(...(look as [number, number, number]));
  camera.updateMatrixWorld();
  return camera;
}

/** Where a point falls in the picture: x and y from -1 to 1 inside the letterbox; behind the camera is nowhere. */
function onScreen(camera: PerspectiveCamera, at: Vector3): { x: number; y: number } {
  const p = at.clone().project(camera);
  return p.z > 1 ? { x: 9, y: 9 } : { x: p.x, y: p.y / LETTERBOX };
}

describe('the flight over the qila', () => {
  it.each(SIGHTS.map((s) => [s.text, s] as const))('shows what is meant by "%s"', (_, { from, to, at }) => {
    const camera = cameraAt((from + to) / 2);
    const seen = onScreen(camera, at);
    expect(Math.abs(seen.x)).toBeLessThan(0.7);
    expect(Math.abs(seen.y)).toBeLessThan(0.8);
    expect(world.lineOfSight(camera.position, at)).toBe(true);
    expect(camera.position.distanceTo(at)).toBeLessThan(34);
  });

  it('keeps the bird in the picture, large enough to be a bird', () => {
    for (let t = 0.5; t <= SECONDS; t += 0.25) {
      const camera = cameraAt(t);
      const bird = birdAt(t);
      const seen = onScreen(camera, bird);
      const height = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(bird);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y)), `at ${t} s`).toBeLessThan(0.92);
      expect(WINGSPAN / height, `at ${t} s`).toBeGreaterThan(0.09);
    }
  });

  it('never goes through a wall, and turns no faster than the eye follows', () => {
    let last: Vector3 | null = null;
    for (let t = 0; t <= SECONDS; t += 0.1) {
      const camera = cameraAt(t);
      expect(world.lineOfSight(camera.position, birdAt(t)), `at ${t} s`).toBe(true);
      expect(world.lineOfSight(birdAt(t), birdAt(t + 0.1)), `at ${t} s`).toBe(true);
      const facing = camera.getWorldDirection(new Vector3());
      if (last) expect((facing.angleTo(last) * 180) / Math.PI / 0.1, `turn at ${t} s`).toBeLessThan(95);
      last = facing;
    }
  });
});
