// The way in. The title page goes up at once, on its own few kilobytes; the game is fetched and made ready behind it.
import { soundContext } from './audio/context';
import { takeAttempt } from './game/attempt';
import { TitlePage } from './ui/titlePage';

const canvas = document.querySelector<HTMLCanvasElement>('#game');

// A browser lets sound start and the pointer be held only inside the press itself, which can come before the game has.
const titlePage = new TitlePage(() => {
  void soundContext().resume();
  canvas?.requestPointerLock()?.catch?.(() => undefined);
});

const kept = takeAttempt();
if (kept) titlePage.goingOn(kept.knowledge?.checkpoint.label ?? null);

async function open(): Promise<void> {
  const { startGame } = await import('./main');
  await startGame(titlePage, kept);
}

open().catch((err: unknown) => {
  console.error(err);
  document.body.dataset.error = String(err);
  titlePage.fail(String(err).includes('WebGL')
    ? 'This browser has WebGL 2 switched off, and the game is drawn with it.'
    : 'The game could not be loaded. Check your connection.');
});
