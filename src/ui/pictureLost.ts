// The graphics card can drop the picture at any time: a driver restarts, a laptop changes cards, another program takes
// the memory. Much of what was drawn once and kept (still shadows, sky, bounced light) is gone with it, so the page is
// opened again rather than patched up. Everything it needs is at hand by then, and it goes on where he was.
import { element } from './theme';

/** Longest wait (ms) for the card to come back before the page is opened again. */
const CARD_PATIENCE = 3000;

/** Calls `lost` once if `canvas` loses its picture. With `true` it says so and opens the page again when the card is back. */
export function watchPicture(canvas: HTMLCanvasElement, lost: () => boolean): void {
  canvas.addEventListener('webglcontextlost', () => {
    if (!lost()) return;
    const notice = element('div', 'kh-screen kh-picture-lost', '<p role="alert">The graphics card dropped the picture. One moment.</p>');
    document.body.append(notice);
    const again = (): void => window.location.reload();
    canvas.addEventListener('webglcontextrestored', again, { once: true });
    setTimeout(again, CARD_PATIENCE);
  }, { once: true });
}
