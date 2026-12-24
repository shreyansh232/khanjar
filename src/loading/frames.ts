// Long work cut into pieces, so the title page keeps answering and moving while the game is made ready behind it.

/** How long (ms) a piece may run: half a frame, which leaves the other half to the page. */
const PIECE = 8;

/** Resolves in the next frame; soon after, if the page is hidden and has none. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (document.hidden) setTimeout(resolve, 16);
    else requestAnimationFrame(() => resolve());
  });
}

/** Does `work` for every item in turn, as many a frame as fit. */
export async function inPieces<T>(items: readonly T[], work: (item: T) => void | Promise<void>): Promise<void> {
  let started = -Infinity;
  for (const item of items) {
    if (performance.now() - started > PIECE) {
      await nextFrame();
      started = performance.now();
    }
    await work(item);
  }
}

/** Resolves after `ms`. */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}
