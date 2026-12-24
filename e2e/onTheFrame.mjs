// Presses timed in the page, on the very frame something happens: a key sent from the suite arrives late on a busy
// machine, and the moment to counter, dodge or strike is over in a few tenths of a second.

/** The presses, for a suite's `run`. They act on the mission's guards. */
export const onTheFrame = (run) => ({
  /** E from a step behind guard 0, 0.1 s after he is placed there and in the page: he is on his beat and soon out of reach. */
  strikeFromBehind: () => run(() => new Promise((done) => {
    const { player, mission } = window.__khanjar;
    const guard = mission.guards[0];
    player.teleport(0, 0, -32, 0);
    guard.position.set(0, 0, -31);
    guard.faceToward({ x: 0, z: 0 }, 100);
    const at = window.__gameTime + 0.1;
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
    window.__onFrame = () => {
      if (window.__gameTime < at) return;
      key('keydown');
      window.__onFrame = () => { key('keyup'); window.__onFrame = undefined; done(); };
    };
  })),

  /**
   * Taps Space in the page on the very frame guard 0's blow is `lead` s away: a key sent from here arrives late on a busy
   * machine. `left` then brings the blow that close. Told after 0.6 s, before he can strike again: whether the blow came,
   * what the blow cost him and how often he rolled.
   */
  dodgeWhenDue: (lead, left) => run(([lead, left]) => new Promise((done) => {
    const { combat, guards: [{ fighter }] } = window.__khanjar.mission;
    const giveUp = window.__gameTime + 6;
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
    const end = (told) => { window.__onFrame = undefined; done(told); };
    let pressed = null;
    let before = 0;
    window.__onFrame = () => {
      const now = window.__gameTime;
      if (pressed === null && fighter.windupLeft > lead) {
        if (now > giveUp) end({ due: false });
      } else if (pressed === null) {
        if (left) fighter.timer = left;
        before = combat.health; // a slow machine may have let an earlier blow land
        key('keydown');
        pressed = now;
      } else {
        key('keyup');
        if (now > pressed + 0.12) window.__khanjar.timeScale = 1;
        if (now > pressed + 0.6) end({ due: true, lost: Math.max(0, before - combat.health), dodged: window.__ev.filter((e) => e.name === 'dodge').length });
      }
    };
  }), [lead, left]),

  /**
   * Taps `code` once guard `i`'s blow is within `lead` s; `first`, if given, runs in the page just before, on the same
   * frame. False when no blow came in 6 s.
   */
  tapWhenDue: (i, lead, code, first) => run(([i, lead, code, first]) => new Promise((done) => {
    const { fighter } = window.__khanjar.mission.guards[i];
    const giveUp = window.__gameTime + 6;
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    const end = (due) => { window.__onFrame = undefined; done(due); };
    window.__onFrame = () => {
      if (fighter.windupLeft > lead) {
        if (window.__gameTime > giveUp) end(false);
        return;
      }
      if (first) new Function(`(${first})()`)();
      key('keydown');
      window.__onFrame = () => { key('keyup'); end(true); };
    };
  }), [i, lead, code, first && String(first)]),

  /** Asks `condition(arg)` in the page on every frame: after how many of the game's seconds it first held, or null within `seconds`. */
  seenWithin: (seconds, condition, arg) => run(([seconds, condition, arg]) => new Promise((done) => {
    const holds = new Function(`return (${condition})`)();
    const start = window.__gameTime;
    window.__onFrame = () => {
      const passed = window.__gameTime - start;
      const seen = holds(arg);
      if (!seen && passed < seconds) return;
      window.__onFrame = undefined;
      done(seen ? +passed.toFixed(2) : null);
    };
  }), [seconds, String(condition), arg]),

  /** Taps E every 0.22 s of the game's time until guard 0 is dead, for at most 9 s; returns how long he lasted. */
  mashUntilDead: () => run(() => new Promise((done) => {
    const [guard] = window.__khanjar.mission.guards;
    const start = window.__gameTime;
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
    let next = start;
    window.__onFrame = () => {
      const now = window.__gameTime;
      if (!guard.alive || now > start + 9) {
        key('keyup');
        window.__onFrame = undefined;
        done(+(now - start).toFixed(2));
      } else if (now >= next) {
        key('keydown');
        next = now + 0.22;
      } else key('keyup');
    };
  })),

  /** Whether the strike prompt shows on some frame within `seconds` of the game's time. */
  promptShows: (seconds) => run((seconds) => new Promise((done) => {
    const end = window.__gameTime + seconds;
    window.__onFrame = () => {
      const shown = document.querySelector('.kh-prompt:not(.kh-hidden)') !== null;
      if (!shown && window.__gameTime < end) return;
      window.__onFrame = undefined;
      done(shown);
    };
  }), seconds),
});
