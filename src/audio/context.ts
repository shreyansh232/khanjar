// The page's one sound context. Browsers let it be heard only once it has been woken inside a click or a key press, so
// the title page can wake it before the rest of the sound has been fetched.
let context: AudioContext | undefined;

export function soundContext(): AudioContext {
  context ??= new AudioContext();
  return context;
}
