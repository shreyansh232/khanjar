// What the suites of the qila's parts do over and over: hear what is said, hold a key until something is so, take up a
// load, come behind a man. Lines are compared with the game's own tables (game.table), never with copies.

export function qilaPlay(game) {
  const { run, page } = game;
  const at = (x, y, z, yaw = 0) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);

  /** Keeps in the page every line shown from now on, frame by frame: a look from here would miss one. */
  const listen = () => run(() => {
    window.__lines = [];
    window.__shown = null;
    const { mission } = window.__khanjar;
    if (mission.__update) return;
    mission.__update = mission.update;
    mission.update = (dt) => {
      mission.__update(dt);
      const line = document.querySelector('.kh-overheard:not(.kh-hidden) .kh-overheard-words')?.textContent ?? null;
      // A line said again after a silence counts again.
      if (line && line !== window.__shown) window.__lines.push(line);
      window.__shown = line;
    };
  });
  const heard = () => run(() => window.__lines);

  /** Whether `texts` have all been said, in this order. */
  async function inOrder(texts) {
    const lines = await heard();
    let from = -1;
    return texts.every((text) => (from = lines.indexOf(text, from + 1)) >= 0);
  }

  const now = () => run(() => {
    const text = (selector) => {
      const el = document.querySelector(selector);
      return el && !el.closest('.kh-hidden') && !el.classList.contains('kh-hidden') ? el.textContent.trim() : null;
    };
    const { mission, player } = window.__khanjar;
    const { x, y, z } = player.position;
    return {
      x, y, z, step: mission.step, state: mission.state, checkpoint: mission.checkpoint, word: mission.word, carrying: mission.portering.carrying,
      holding: mission.double.holding, deskDone: mission.double.deskDone, nathuDead: mission.nathuDead,
      objective: text('.kh-objective p'), toast: text('.kh-toast'), action: text('.kh-action'), strike: text('.kh-prompt:not(.kh-action)'),
      warning: text('.kh-warning'), goal: document.querySelector('.kh-safehouse:not(.kh-hidden) .kh-marker-label')?.textContent ?? null,
    };
  });

  /** Waits (game time) until `pred(now())` holds; returns the last reading. */
  async function wait(pred, seconds) {
    const end = (await game.gameTime()) + seconds;
    let s = await now();
    while (!pred(s) && (await game.gameTime()) < end) {
      await page.waitForTimeout(30);
      s = await now();
    }
    return s;
  }

  async function holdKey(key, pred, seconds) {
    await page.keyboard.down(key);
    const s = await wait(pred, seconds);
    await page.keyboard.up(key);
    return s;
  }

  /** The left button, handed to the game: a headless page gets no pointer to click with. */
  const click = () => run(() => { window.__khanjar.player.ctx.input.pressed.add('Mouse0'); });

  /** The place in `mission.guards` of the first man whose patrol in FORT_PLAN has `mark`; four street guards come first. */
  const manOf = (mark) => run(async (mark) => {
    const { FORT_PLAN } = await import('/src/world/fortPlan.ts');
    return 4 + FORT_PLAN.patrols.findIndex((patrol) => patrol[mark] !== undefined);
  }, mark);

  /** Picks a sack off the heap on the maidan; returns whether it is up. */
  async function takeUp() {
    await run(() => {
      const { player, mission } = window.__khanjar;
      const { x, z } = mission.portering.interactions[0].at();
      player.teleport(x, 0, z + 1, Math.PI);
    });
    await game.waitGame(0.3);
    await page.keyboard.press('KeyE');
    await game.waitGame(1.5);
    return (await now()).carrying;
  }

  /** Comes up behind a man, `whom` being 'nathu' or 'mukund', and taps E 0.2 s later to the frame: Nathu strolls on. */
  const eFromBehind = (whom) => run((whom) => new Promise((resolve) => {
    const { player, mission } = window.__khanjar;
    const man = whom === 'nathu' ? mission.double.nathu : mission.target;
    const yaw = man.character.root.rotation.y;
    const { x, y, z } = man.position;
    player.teleport(x - Math.sin(yaw), y, z - Math.cos(yaw), yaw);
    const due = window.__gameTime + 0.2;
    window.__onFrame = () => {
      if (window.__gameTime < due) return;
      window.__onFrame = null;
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
      resolve();
    };
  }), whom);

  const speed = (n) => run((n) => { window.__khanjar.timeScale = n; }, n);

  /** Falls, and goes on from the last checkpoint. Leaves him unkillable and unseen again. */
  async function dieAndGoOn() {
    await game.setInvulnerable(false);
    await run(() => window.__khanjar.player.kill());
    await game.waitState('failed');
    await game.setInvulnerable(true);
    await game.waitGame(1.5);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__khanjar.mission.state !== 'failed');
    await game.waitGame(0.5);
  }

  return { at, listen, heard, inOrder, now, wait, holdKey, click, manOf, takeUp, eFromBehind, speed, dieAndGoOn };
}
