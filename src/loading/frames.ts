// Long work cut into pieces, so the title page keeps answering and moving while the game is made ready behind it.

/** How long (ms) a piece may run: half a frame, which leaves the other half to the page. */
const PIECE = 8;

/** Resolves in the next frame; at once in a hidden tab, which has none, or as soon as the tab is hidden. */
export function nextFrame(): Promise<void> {
  if (document.hidden) return breath();
  return new Promise((resolve) => {
    const go = (): void => {
      document.removeEventListener('visibilitychange', go);
      resolve();
    };
    document.addEventListener('visibilitychange', go);
    requestAnimationFrame(go);
  });
}

/** Lets the page do what else is due. In a hidden tab timers come once a second, so there it goes by a message instead. */
export function breath(): Promise<void> {
  if (!document.hidden) return wait(0);
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (): void => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** A pause to take between the steps of long work, as often as one likes: it only waits for the next frame once a piece has gone by since the last wait. */
export function breaks(): () => Promise<void> {
  let started = -Infinity;
  return async () => {
    if (performance.now() - started <= PIECE) return;
    await nextFrame();
    started = performance.now();
  };
}

/** Does `work` for every item in turn, as many a frame as fit. */
export async function inPieces<T>(items: readonly T[], work: (item: T) => void | Promise<void>): Promise<void> {
  const pause = breaks();
  for (const item of items) {
    await pause();
    await work(item);
  }
}

/** Resolves after `ms`. */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}
