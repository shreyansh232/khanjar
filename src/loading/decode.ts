// Has picture files made ready for the graphics card by a few workers, or here where none will start: slower and
// unpacked, but the picture comes.
import { startWorker } from '../core/worker';
import type { Blocks, PictureDone, PictureJob } from './picture.worker';
import { unpack } from './unpack';

export type Prepared = { readonly bitmap: ImageBitmap } | { readonly blocks: Blocks };

/** Packing keeps a processor busy for up to a second a picture; one is left to the game, one to the browser. */
const MOST = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));

interface Order {
  readonly job: PictureJob;
  readonly resolve: (done: Prepared) => void;
  readonly reject: (reason: unknown) => void;
}

interface Desk { readonly worker: Worker; readonly orders: Map<number, Order> }

const desks: Desk[] = [];
let jobs = 0;
/** No worker will start in this browser. */
let alone = false;

/** The picture in `file` as the graphics card takes it: packed if `pack` says as what, and if this browser can. */
export function prepare(file: Blob, flip: boolean, pack: PictureJob['pack']): Promise<Prepared> {
  const desk = alone ? null : quietest();
  const job: PictureJob = { id: jobs++, file, flip, pack };
  return new Promise((resolve, reject) => {
    const order = { job, resolve, reject };
    if (!desk) return doHere(order);
    desk.orders.set(job.id, order);
    desk.worker.postMessage(job);
  });
}

function doHere({ job, resolve, reject }: Order): void {
  unpack(job.file, job.flip).then((bitmap) => resolve({ bitmap }), reject);
}

function quietest(): Desk | null {
  if (desks.length < MOST) hire();
  return desks.length ? desks.reduce((best, desk) => (desk.orders.size < best.orders.size ? desk : best)) : null;
}

function hire(): void {
  const orders = new Map<number, Order>();
  const worker = startWorker(() => new Worker(new URL('./picture.worker.ts', import.meta.url), { type: 'module' }), (why) => {
    if (!alone) console.warn('pictures are unpacked without a worker:', why);
    alone = true;
    for (const order of orders.values()) doHere(order);
    orders.clear();
  });
  if (!worker) return;
  worker.onmessage = ({ data }: MessageEvent<PictureDone>): void => {
    const order = orders.get(data.id);
    orders.delete(data.id);
    if ('failed' in data) order?.reject(new Error(data.failed));
    else order?.resolve(data);
  };
  desks.push({ worker, orders });
}
