// The light that never changes, gathered for the renderer to bake: the unmoving world and what bounces around it.
import type { Object3D } from 'three';
import type { Collider } from '../core/collision';
import { startWorker } from '../core/worker';
import type { GlowSource } from './bounceGrid';
import type { BounceRequest, BounceVolume } from './bounce.worker';
import { SUN_DIRECTION } from './sun';

export interface StillWorld {
  readonly world: Object3D;
  /** Filled in once the worker has answered. */
  bounce: BounceVolume | null;
  /** Resolves when it has, or has failed to. */
  readonly answered: Promise<void>;
}

/** Starts working out the bounced light off colliders and lamps; `still.bounce` appears when it is done. */
export function gatherStillLight(world: Object3D, colliders: readonly Collider[], lamps: readonly GlowSource[]): StillWorld {
  // Nothing in it ever moves, so its matrices need not be put together again every frame.
  world.traverse((o) => { o.matrixAutoUpdate = false; });
  const solid = colliders.filter((c) => c.tag !== 'bounds');
  const request: BounceRequest = {
    boxes: Float32Array.from(solid.flatMap(({ box: { min, max } }) => [min.x, min.y, min.z, max.x, max.y, max.z])),
    lamps: Float32Array.from(lamps.flatMap(({ at, color }) => [at.x, at.y, at.z, ...color])),
    sun: [SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z],
  };
  const still: StillWorld = {
    world,
    bounce: null,
    answered: new Promise((resolve) => {
      // Without it the world keeps plain open-sky light: flatter, but complete.
      const worker = startWorker(() => new Worker(new URL('./bounce.worker.ts', import.meta.url), { type: 'module' }), (why) => {
        console.warn('bounced light unavailable:', why);
        resolve();
      });
      if (!worker) return;
      worker.onmessage = ({ data }: MessageEvent<BounceVolume>): void => {
        still.bounce = data;
        worker.terminate();
        resolve();
      };
      worker.postMessage(request, [request.boxes.buffer, request.lamps.buffer]);
    }),
  };
  return still;
}
