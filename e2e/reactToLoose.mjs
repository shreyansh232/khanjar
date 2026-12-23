// A player's reaction to an archer, timed in the page so that a slow machine cannot shift it.

/**
 * Holds `held` and taps `tapped` in the page `delay` s of game time after the next arrow is loosed, for `seconds`.
 * Returns the game times of that loose, of the press and of the arrow's hit, to tell why a dodge failed.
 */
export const reactingWith = (run) => (held, tapped, delay, seconds) => run(async ([held, tapped, delay, seconds]) => {
  const { events } = await import('/src/core/events.ts');
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  let loosed = Infinity;
  const at = {};
  const off = [
    events.on('arrowLoose', () => { loosed = Math.min(loosed, window.__gameTime); }),
    events.on('arrowHit', () => { at.hit ??= window.__gameTime; }),
  ];
  const giveUp = window.__gameTime + 4;
  await new Promise((resolve) => {
    let pressed = false;
    window.__onFrame = () => {
      const since = window.__gameTime - loosed;
      if (!pressed && since >= delay) { key('keydown', held); key('keydown', tapped); pressed = true; at.press = window.__gameTime; }
      if (since < delay + seconds && window.__gameTime < giveUp) return;
      window.__onFrame = null;
      key('keyup', tapped); key('keyup', held);
      resolve();
    };
  });
  off.forEach((stop) => stop());
  return { loose: loosed, ...at };
}, [held, tapped, delay, seconds]);
