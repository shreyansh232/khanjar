// Runs the game frame by frame, in the order that suits the browser.
import type { WebGLRenderer } from 'three';
import { frameBegins } from './frameTime';

export interface Frame {
  /** Moves the game on. */
  step(): void;
  /** Draws the next picture without showing it. */
  drawAhead(): void;
  /** Shows the picture drawn ahead, or draws one now. */
  show(): void;
}

/**
 * Safari does not begin a frame before the graphics card is done with the last one. If the game's own work and the
 * drawing both waited for the frame, they would follow each other instead of overlapping; the card would stand idle in
 * between, slow its clock down because of that, and end at a third of the frames it can do.
 */
const WAITS_FOR_CARD = /^Apple/.test(globalThis.navigator?.vendor);

/** `early`: work out and draw each frame as soon as the one before is on the screen. It costs a frame of delay between key and picture. */
export function runFrames(renderer: WebGLRenderer, frame: Frame, early = WAITS_FOR_CARD): void {
  if (!early) {
    renderer.setAnimationLoop(() => {
      frameBegins();
      frame.step();
      frame.show();
    });
    return;
  }
  let due = false;
  const prepare = (): void => {
    if (!due) return;
    due = false;
    frame.step();
    frame.drawAhead();
  };
  const afterwards = new MessageChannel(); // a timer would wait for some ms first
  afterwards.port1.onmessage = prepare;
  renderer.setAnimationLoop(() => {
    prepare(); // the frame may have come before the message
    frameBegins();
    frame.show();
    due = true;
    afterwards.port2.postMessage(null);
  });
}
