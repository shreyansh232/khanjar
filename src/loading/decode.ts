// Has picture files unpacked by a worker, or here where none will start: slower, but the picture comes.
import { startWorker } from '../core/worker';
import type { PictureDone, PictureJob } from './picture.worker';
import { unpack } from './unpack';

interface Order {
  readonly job: PictureJob;
  readonly resolve: (bitmap: ImageBitmap) => void;
  readonly reject: (reason: unknown) => void;
}

const orders = new Map<number, Order>();
let jobs = 0;
/** Undefined before the first picture; null once it is known that none will work. */
let worker: Worker | null | undefined;

export function decode(file: Blob, flip: boolean): Promise<ImageBitmap> {
  if (worker === undefined) worker = hire();
  if (!worker) return unpack(file, flip);
  const job: PictureJob = { id: jobs++, file, flip };
  return new Promise((resolve, reject) => {
    orders.set(job.id, { job, resolve, reject });
    worker!.postMessage(job);
  });
}

function hire(): Worker | null {
  const hired = startWorker(() => new Worker(new URL('./picture.worker.ts', import.meta.url), { type: 'module' }), (why) => {
    console.warn('pictures are unpacked without a worker:', why);
    worker = null;
    for (const { job, resolve, reject } of orders.values()) unpack(job.file, job.flip).then(resolve, reject);
    orders.clear();
  });
  if (hired) hired.onmessage = ({ data }: MessageEvent<PictureDone>): void => {
    const order = orders.get(data.id);
    orders.delete(data.id);
    if ('bitmap' in data) order?.resolve(data.bitmap);
    else order?.reject(new Error(data.failed));
  };
  return hired;
}
