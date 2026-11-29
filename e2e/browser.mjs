// Shared Playwright helpers: start a Vite server and open the game in headless Chromium with WebGL.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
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

export async function startServer() {
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  const { port } = server.httpServer.address();
  return { url: `http://localhost:${port}/`, close: () => server.close() };
}

/** Opens the game page and waits until main.ts has finished loading assets. */
export async function openGame(url, { width = 1280, height = 720 } = {}) {
  const browser = await chromium.launch({
    executablePath: findChromium(),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width, height } });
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
