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
        p.update = (dt) => { window.__gameTime += dt; update(dt); };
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
    /** Polls the player until `pred(state)` holds or `seconds` of game time pass; returns the last state. */
    async until(pred, seconds = 6) {
      const end = (await game.gameTime()) + seconds;
      const alive = stallGuard(seconds);
      let s = await game.player();
      while (!pred(s) && (await game.gameTime()) < end) {
        alive();
        await page.waitForTimeout(20);
        s = await game.player();
      }
      return s;
    },
    /** Holds `keys` together until `pred` holds (or times out); returns the last state. */
    async holdUntil(keys, pred, seconds = 6) {
      for (const k of keys) await page.keyboard.down(k);
      const s = await game.until(pred, seconds);
      for (const k of [...keys].reverse()) await page.keyboard.up(k);
      return s;
    },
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
     * false, e.g. to film a fight) guards ignore him.
     */
    setInvulnerable: (on, { blind = on } = {}) => run(({ on, blind }) => {
      const { player: p, mission } = window.__khanjar;
      if (on) { window.__realKill ??= p.kill.bind(p); p.kill = () => undefined; } else p.kill = window.__realKill;
      for (const g of [...mission.guards, ...mission.watch]) {
        g.__update ??= g.update.bind(g);
        g.update = blind ? (dt, sighting) => g.__update(dt, { ...sighting, watching: false }) : g.__update;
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
