// The page's one sound context. Browsers let it be heard only once it has been woken inside a click or a key press, so
// the title page can wake it before the rest of the sound has been fetched.
let context: AudioContext | undefined;

export function soundContext(): AudioContext {
  context ??= keptAwake(new AudioContext());
  return context;
}

/** Calls `act` inside the next click or key press. */
export function onNextGesture(act: () => void): void {
  const once = (): void => {
    window.removeEventListener('pointerdown', once, true);
    window.removeEventListener('keydown', once, true);
    act();
  };
  window.addEventListener('pointerdown', once, true);
  window.addEventListener('keydown', once, true);
}

/** Safari stops the sound when a call comes in, the screen sleeps or the headphones change, and does not start it again. */
function keptAwake(sound: AudioContext): AudioContext {
  let heard = false;
  sound.addEventListener('statechange', () => {
    if (sound.state === 'running') heard = true;
    else if (heard && sound.state !== 'closed') onNextGesture(() => void sound.resume());
  });
  return sound;
}
