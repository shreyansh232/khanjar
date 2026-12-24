// The parts of the town: asked of their workers as the game starts to load, put up once the materials are there.
import type { Material, Object3D } from 'three';
import { startWorker } from '../core/worker';
import type { Plot } from './agra/fading';
import { FarTown } from './agra/farTown';
import { InSteps, type Stepped } from './agra/inSteps';
import type { Part, Remainder } from './cutTown';
import { letGoOfAll } from './lean';
import type { MaterialKey } from './materials';
import { meshOf, putUp } from './meshes';
import { unpackPlot, unpackRest } from './parcel';
import type { TownMessage } from './town.worker';

export interface Town {
  readonly plots: readonly Plot[];
  readonly rest: Remainder;
}

/** Cut by a worker, or by the page itself where that fails: slower to load, but the same town. */
export function askForTown(part: Part): Promise<Town> {
  return new Promise((resolve, reject) => {
    const plots: Plot[] = [];
    const worker = startWorker(() => new Worker(new URL('./town.worker.ts', import.meta.url), { type: 'module' }), (why) => {
      console.warn(`the page puts the ${part} together itself:`, why);
      cutHere(part).then(resolve, reject);
    });
    if (!worker) return;
    worker.onmessage = ({ data }: MessageEvent<TownMessage>): void => {
      if ('plot' in data) {
        plots.push(unpackPlot(data.plot));
        return;
      }
      worker.terminate();
      resolve({ plots, rest: unpackRest(data.rest) });
    };
    worker.postMessage(part);
  });
}

async function cutHere(part: Part): Promise<Town> {
  const { cutTown } = await import('./cutTown');
  const plots: Plot[] = [];
  return { rest: cutTown(part, (plot) => plots.push(plot)), plots };
}

/** Puts up one part of the town: near by a mesh for each material, farther off its part of the far town (farTown.ts). */
export async function raise(parent: Object3D, { plots, rest }: Town, materials: Record<MaterialKey, Material>, far: Material, pause: () => Promise<void>): Promise<void> {
  await pause();
  const near = new InSteps(plots.map((plot) => stepsOf(plot, materials)), 'world:plots');
  parent.add(near);
  await pause();
  parent.add(new FarTown(plots.map((p) => ({ firstShape: 2, shapes: p.far })), (plot) => near.stepOf(plot), far));
  await pause();
  putUp(parent, rest, materials, true);
}

function stepsOf({ at, from, near, plain }: Plot, materials: Record<MaterialKey, Material>): Stepped {
  const full = near.map(({ key, shape }) => meshOf(key, shape, materials[key], true));
  const plainly = full.map((mesh, i) => {
    const shape = plain[i];
    const again = mesh.clone();
    if (shape) again.geometry = letGoOfAll(shape);
    return again;
  });
  return { at, from, shown: [full, plainly] };
}
