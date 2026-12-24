// Shared Playwright helpers: start a Vite server and open the game in headless Chromium with WebGL.
// Set SOFTWARE_GL=1 to force SwiftShader, BROWSER_ENGINE=webkit to play in Safari's engine.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import * as playwright from 'playwright-core';
import { createServer } from 'vite';

/** Newest Chrome-for-Testing build already in the Playwright cache. */
function findChromium() {
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const builds = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
  for (const build of builds) {
    const exe = join(cache, build, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
    if (existsSync(exe)) return exe;
  }
  throw new Error(`No Chromium build in ${cache}; run: npx playwright install chromium`);
}

/** `watch: false` stops other people's edits from reloading the page mid-test. */
export async function startServer({ watch = true } = {}) {
  const server = await createServer({
    server: { port: 0, hmr: watch, watch: watch ? {} : null },
    logLevel: 'error',
  });
  await server.listen();
  const { port } = server.httpServer.address();
  return { url: `http://localhost:${port}/`, close: () => server.close() };
}

/** Real GPU via Metal on macOS (fast, true-to-life); software WebGL elsewhere (e.g. CI). */
const GPU_ARGS = process.platform === 'darwin' && !process.env.SOFTWARE_GL
  ? ['--use-angle=metal', '--ignore-gpu-blocklist']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** Starts Chromium (the build found above), or Playwright's own WebKit or Firefox. */
function launch(name) {
  return name === 'chromium' ? playwright.chromium.launch({ executablePath: findChromium(), args: GPU_ARGS }) : playwright[name].launch();
}

/**
 * A browser with one empty page. Now and then, when several start at once, the page's process never comes up and
 * Playwright would wait for ever: after 30 s that browser is given up and a second one tried.
 */
export async function openPage(viewport, name = process.env.BROWSER_ENGINE ?? 'chromium') {
  for (const last of [false, true]) {
    const browser = await launch(name);
    const page = await Promise.race([browser.newPage({ viewport }), sleep(30_000, null, { ref: false })]);
    if (page) return { browser, page };
    console.log(`the browser opened no page within 30 s${last ? '' : ', trying another'}`);
    await Promise.race([browser.close(), sleep(5_000, null, { ref: false })]);
  }
  throw new Error('two browsers in a row opened no page');
}

/** Opens the game page and waits until main.ts has finished loading assets. */
export async function openGame(url, { width = 1280, height = 720 } = {}) {
  const { browser, page } = await openPage({ width, height });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 120_000 });
  const failed = await page.evaluate(() => document.body.dataset.error);
  if (failed) throw new Error(`Game failed to boot: ${failed}`);
  return { browser, page, errors };
}

/** Holds a key for `ms` milliseconds of game time. */
export async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}
