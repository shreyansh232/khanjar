// What the mission suite does over and over in the qila: go somewhere, start afresh with guards who look away, hold one
// still, put Arman beside Mukund and strike.

export function fortHelpers(game) {
  const { run } = game;
  const at = (x, y, z, yaw = 0) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
  const done = () => run(() => window.__khanjar.mission.done);
  const action = () => run(() => {
    const el = document.querySelector('.kh-action');
    return el && !el.classList.contains('kh-hidden') ? el.textContent : null;
  });
  const hasCollider = (tag) => run((tag) => window.__khanjar.collision.colliders.some((c) => c.tag === tag), tag);

  /** Restart, then make every guard blind and deaf (they ignore the player) unless `blind` is false. */
  async function fresh({ blind = true } = {}) {
    await game.holdRestart();
    await game.waitState('stalk', 5000);
    await game.givePass(); // only with the clerk's pass is Mukund to be had
    await game.waitGame(0.3);
    await run(({ blind }) => {
      const { mission, player } = window.__khanjar;
      for (const g of mission.guards) { if (g.__update) g.update = g.__update; delete g.act; delete g.hear; }
      window.__khanjar.timeScale = 1;
      if (blind) {
        for (const g of mission.guards) {
          g.__update ??= g.update.bind(g);
          g.update = (dt, s) => g.__update(dt, { ...s, watching: false });
          g.hear = () => undefined;
        }
      }
      window.__realKill ??= player.kill.bind(player);
      player.kill = () => undefined;
    }, { blind });
  }

  /** Holds a guard still where it is. */
  const still = (i) => run((i) => { window.__khanjar.mission.guards[i].act = () => undefined; }, i);

  /** Puts him 1 m behind Mukund and taps E 0.2 s later to the frame. */
  const strikeMukund = () => run(() => new Promise((resolve) => {
    const { mission: { target }, player } = window.__khanjar;
    const { x, y, z } = target.position;
    const yaw = target.character.root.rotation.y;
    player.teleport(x - Math.sin(yaw), y, z - Math.cos(yaw), yaw);
    const due = window.__gameTime + 0.2;
    window.__onFrame = () => {
      if (window.__gameTime < due) return;
      window.__onFrame = null;
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
      resolve();
    };
  }));

  const havildarIndex = () => run(() => window.__khanjar.mission.guards.findIndex((g) => g.hasKey));

  return { at, done, action, hasCollider, fresh, still, strikeMukund, havildarIndex };
}
