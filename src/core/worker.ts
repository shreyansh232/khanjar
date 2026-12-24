/**
 * Starts the worker that `make` makes. If the browser refuses, or it breaks down later, `failed` hears why, never before
 * this has returned: whoever asked for it does the work itself or goes without, and the player sees no error.
 */
export function startWorker(make: () => Worker, failed: (why: string) => void): Worker | null {
  try {
    const worker = make();
    worker.onerror = (e): void => {
      e.preventDefault(); // dealt with
      worker.terminate();
      failed(e.message);
    };
    return worker;
  } catch (err) {
    queueMicrotask(() => failed(String(err)));
    return null;
  }
}
