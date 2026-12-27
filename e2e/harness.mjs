// Shared helpers for e2e suites: boot the game, read/drive the player, measure game time, report.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openGame, startServer } from './browser.mjs';

export const SHOTS = join(import.meta.dirname, 'shots');

/** Throws once far more wall time has passed than `seconds` of game could need: the world has stopped. */
function stallGuard(seconds) {
  const deadline = Date.now() + 30_000 + seconds * 10_000;
  return () => {
    if (Date.now() > deadline) throw new Error(`game time stood still while waiting ${seconds} game seconds`);
  };
}

/**
 * Cutscenes are off (`?nocutscenes`) unless a suite asks for them, so play checks start in play. A suite given a
 * `limit` in seconds is failed and ended when it runs past it, so a stuck one never sits on a browser slot.
 */
export async function bootGame({ cutscenes = false, limit = 0 } = {}) {
  const started = Date.now();
  const watchdog = limit ? setTimeout(() => {
    console.log(`FAIL suite ran past its ${limit} s limit`);
    process.exit(1);
  }, limit * 1000) : undefined;
  mkdirSync(SHOTS, { recursive: true });
  const server = await startServer({ watch: false });
  const { browser, page, errors } = await openGame(cutscenes ? server.url : `${server.url}?nocutscenes`);
  const results = [];
  const run = (fn, arg) => page.evaluate(fn, arg);

  const game = {
    page,
    errors,
    run,
    check(name, ok, info = '') {
      results.push({ name, ok });
      console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`);
    },
    shot: (name) => page.screenshot({ path: join(SHOTS, name), timeout: 60_000 }),
    missionState: () => run(() => window.__khanjar.mission.state),
    waitState: (s, ms = 15_000) =>
      page.waitForFunction((s) => window.__khanjar.mission.state === s, s, { timeout: ms }).then(() => true, () => false),
    player: () => run(() => {
      const p = window.__khanjar.player;
      return { x: p.position.x, y: p.position.y, z: p.position.z, mode: p.mode, gait: p.gait, onRoof: p.onRoof };
    }),
    /** Places the player facing north (+Z) with the camera behind, so W = +Z and D = -X. */
    teleport: (x, y, z) => run(([x, y, z]) => window.__khanjar.player.teleport(x, y, z, 0), [x, y, z]),
    /** Starts the mission and counts game time from the dt the player sees. */
    async begin() {
      await page.click('#start');
      await game.waitState('stalk');
      await run(() => {
        const p = window.__khanjar.player;
        const update = p.update.bind(p);
        window.__gameTime = 0;
        // Every frame's state since the last look, so a slow poll still sees what happened between two looks.
        window.__trail = [];
        p.update = (dt) => {
          window.__gameTime += dt;
          update(dt);
          const { x, y, z } = p.position;
          window.__trail.push({ x, y, z, mode: p.mode, gait: p.gait, onRoof: p.onRoof, t: window.__gameTime });
          if (window.__trail.length > 2000) window.__trail.shift();
          window.__onFrame?.();
        };
      });
    },
    gameTime: () => run(() => window.__gameTime),
    async waitGame(seconds) {
      const end = (await game.gameTime()) + seconds;
      const alive = stallGuard(seconds);
      while ((await game.gameTime()) < end) {
        alive();
        await page.waitForTimeout(20);
      }
    },
    /**
     * Waits until `pred(state)` held on some frame or `seconds` of game time pass; returns that frame's state (`t`: its
     * game time), or the last one.
     */
    async until(pred, seconds = 6) {
      await game.look();
      return game.untilSince(pred, seconds);
    },
    /** The frames since the last look. */
    look: () => run(() => window.__trail?.splice(0) ?? []),
    /** The same, but the frames since the last look count too. */
    async untilSince(pred, seconds) {
      let s = { ...(await game.player()), t: await game.gameTime() };
      const end = s.t + seconds;
      const alive = stallGuard(seconds);
      while (!pred(s) && s.t < end) {
        alive();
        await page.waitForTimeout(20);
        const frames = await game.look();
        s = frames.find(pred) ?? frames.at(-1) ?? s;
      }
      return s;
    },
    /**
     * Like `holdUntil`, but the keys are let go in the page on the very frame `stop(player)` first holds, for stops a
     * poll would overshoot. `stop` runs in the page: it can only use its argument.
     */
    async holdToFrame(keys, stop, seconds = 6) {
      for (const k of keys) await page.keyboard.down(k);
      await run(([keys, stop, seconds]) => new Promise((resolve) => {
        const reached = new Function('player', `return (${stop})(player)`);
        const end = window.__gameTime + seconds;
        window.__onFrame = () => {
          if (!reached(window.__khanjar.player) && window.__gameTime < end) return;
          window.__onFrame = null;
          for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
          resolve();
        };
      }), [keys, String(stop), seconds]);
      for (const k of [...keys].reverse()) await page.keyboard.up(k);
      return game.player();
    },
    /**
     * Watches for the frame he next moves off; the function returned reads its game time. On a busy machine the key
     * presses alone can take a second, which must not count as his.
     */
    async noteSetOff() {
      await run(() => {
        const { position } = window.__khanjar.player;
        const from = position.clone();
        window.__setOff = null;
        window.__onFrame = () => {
          if (position.distanceTo(from) < 0.02) return;
          window.__setOff = window.__gameTime;
          window.__onFrame = undefined;
        };
      });
      return () => run(() => window.__setOff);
    },
    /** Holds `keys` together until `pred` holds (or times out); returns the last state. */
    async holdUntil(keys, pred, seconds = 6) {
      // What happens while the keys go down counts: on a busy machine a whole fall can fit in there.
      await game.look();
      for (const k of keys) await page.keyboard.down(k);
      const s = await game.untilSince(pred, seconds);
      for (const k of [...keys].reverse()) await page.keyboard.up(k);
      return s;
    },
    /** A value out of the game's own tables, so that no suite keeps a copy of it. */
    table: (module, name) => run(async ([module, name]) => (await import(module))[name], [module, name]),
    /** The clerk done with and his pass in Arman's sash: for checks about what comes after (clerk.e2e plays how). */
    givePass: () => run(() => {
      const { trail } = window.__khanjar.mission;
      trail.restore({ ...trail.snapshot(), taken: true });
    }),
    /** R: one press on an end page, held in play. */
    async holdRestart() {
      await page.keyboard.down('KeyR');
      await game.waitGame(1);
      await page.keyboard.up('KeyR');
    },
    /** Holds R and waits until the restart has run (the state may already read 'stalk' before it). */
    async restart() {
      await game.holdRestart();
      await game.waitState('stalk');
      await game.waitGame(0.2);
    },
    /** A guard may spot the player mid-check; restart so the next check starts in 'stalk'. */
    async freshStalk() {
      if ((await game.missionState()) === 'stalk') return;
      await game.holdRestart();
      await game.waitState('stalk', 5000);
    },
    /**
     * Guards can't end movement checks early while this is on: the player can't die and (unless `blind` is
     * false, e.g. to film a fight) guards neither see nor hear him.
     */
    setInvulnerable: (on, { blind = on } = {}) => run(({ on, blind }) => {
      const { player: p, mission } = window.__khanjar;
      // Switching it off before it was ever on leaves the player as he is: there is nothing to give back.
      if (on) { window.__realKill ??= p.kill.bind(p); p.kill = () => undefined; } else if (window.__realKill) p.kill = window.__realKill;
      for (const g of [...mission.guards, ...mission.hall, ...mission.watch]) {
        g.__update ??= g.update.bind(g);
        g.update = blind ? (dt, sighting) => g.__update(dt, { ...sighting, watching: false }) : g.__update;
        if (blind) g.hear = () => undefined; else delete g.hear;
      }
    }, { on, blind }),
    async finish() {
      await browser.close();
      await server.close();
      clearTimeout(watchdog);
      const failed = results.filter((r) => !r.ok).length;
      console.log(`\n${results.length - failed}/${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)} s — screenshots in e2e/shots/`);
      return failed;
    },
  };
  return game;
}
