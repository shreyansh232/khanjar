// How the game arrives: a production build over a slow line. The title page must be there before the game is, take an
// early Begin and keep it, say so when the line breaks, and ask nothing of any other site.
// Run: node e2e/arrival.e2e.mjs [folder of a build] — without one it makes its own.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { openPage } from './browser.mjs';
import { host } from './tools/host.mjs';

const SHOTS = join(import.meta.dirname, 'shots');
mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`);
};
const watchdog = setTimeout(() => { console.log('FAIL suite ran past its 170 s limit'); process.exit(1); }, 170_000);

const given = process.argv[2];
const dist = given ? resolve(given) : mkdtempSync(join(tmpdir(), 'arrival-'));
if (!given) await build({ build: { outDir: dist, emptyOutDir: true }, logLevel: 'error' });

const { browser, page: first } = await openPage({ width: 1280, height: 720 });
/** A page of its own on a line of `mbit`, before it has gone anywhere. */
async function visit(mbit) {
  const site = await host(dist, { mbit, latency: 40 });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const [errors, elsewhere] = [[], []];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(site.url) && !/^(data|blob):/.test(r.url())) elsewhere.push(r.url()); });
  return { site, page, errors, elsewhere, leave: async () => { await context.close(); await site.close(); } };
}
const text = (page) => page.locator('.kh-status').textContent();
const playing = (page) => page.waitForFunction(() => window.__khanjar?.story?.playing === 'prologue', null, { timeout: 90_000 }).then(() => true, () => false);

try {
  await first.close();
  {
    const { site, page, errors, elsewhere, leave } = await visit(12);
    await page.goto(site.url, { waitUntil: 'commit' });
    await page.waitForSelector('#start');
    const fetched = site.bytesBy(Date.now());
    check('the title is up before the game is fetched', fetched < 1e6 && !(await page.evaluate(() => window.__khanjar)), `${Math.round(fetched / 1000)} KB`);
    await page.evaluate(() => document.fonts.ready);
    const faces = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`));
    check('its typefaces come with it', faces.length >= 3, faces);
    await page.screenshot({ path: join(SHOTS, 'arrival-1-title.png') });
    await page.click('#start');
    check('an early Begin says what it waits for', /ready/.test(await text(page)) && await page.locator('#start').isVisible(), await text(page));
    // Counted by whole files, so on this line the first big ones take a while to show.
    const moved = await page.evaluate(() => new Promise((done) => {
      const asked = performance.now();
      const look = () => {
        const bar = document.querySelector('.kh-readying');
        const share = bar ? Number(bar.ariaValueNow) : 100; // no value yet counts as 0
        const seconds = (performance.now() - asked) / 1000;
        if (share > 0 || seconds > 6) done({ share, seconds: +seconds.toFixed(1) });
        else requestAnimationFrame(look);
      };
      look();
    }));
    check('and shows how far it is', moved.share > 0 && moved.share < 100, moved);
    await page.screenshot({ path: join(SHOTS, 'arrival-2-asked.png') });
    const told = page.waitForFunction(() => /graphics/.test(document.querySelector('.kh-status')?.textContent), null, { timeout: 90_000 });
    check('then says that it prepares the graphics', await told.then(() => true, () => false));
    const early = await page.locator('.kh-marker:not(.kh-hidden)').count();
    check('with no marker about that has no place yet', early === 0, `${early} seen`);
    await page.screenshot({ path: join(SHOTS, 'arrival-2b-graphics.png') });
    check('then opens by itself', await playing(page));
    check('with its sound on', await page.evaluate(() => window.__khanjar.audio.contextState) === 'running');
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(SHOTS, 'arrival-3-open.png') });
    check('nothing is asked of any other site', elsewhere.length === 0, elsewhere);
    check('no errors', errors.length === 0, errors);
    await leave();
  }
  {
    const { site, page, leave } = await visit(0);
    await page.goto(site.url, { waitUntil: 'commit' });
    await page.waitForSelector('#start');
    await page.keyboard.press('Enter');
    check('Enter begins early too', /ready/.test(await text(page)));
    check('and opens once', await playing(page) && await page.evaluate(() => window.__khanjar.story.seen.length) === 1);
    await leave();
  }
  {
    const { site, page, errors, leave } = await visit(0);
    const warnings = [];
    page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
    await page.addInitScript(() => {
      WebGL2RenderingContext.prototype.fenceSync = () => { throw new Error('no fences here'); };
      window.Worker = class { constructor() { throw new Error('no workers here'); } };
    });
    await page.goto(site.url, { waitUntil: 'commit' });
    await page.waitForSelector('#start');
    await page.click('#start');
    check('a browser that cannot prepare the graphics and has no workers still gets the game', await playing(page) && errors.length === 0, errors);
    check('and says so only in its console', warnings.filter((w) => /beforehand|bounced light|without a worker/.test(w)).length === 3, warnings);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(SHOTS, 'arrival-5-without.png') });
    await leave();
  }
  {
    const { site, page, leave } = await visit(12);
    await page.goto(site.url, { waitUntil: 'commit' });
    await page.waitForSelector('#start');
    await page.click('#start');
    site.cut();
    await page.waitForSelector('.kh-has-failed', { timeout: 30_000 });
    check('a broken line is owned up to', await page.locator('#start').textContent() === 'Try again', await text(page));
    await page.screenshot({ path: join(SHOTS, 'arrival-4-failed.png') });
    site.cut(false);
    await page.click('#start');
    await page.waitForSelector('.kh-screen:not(.kh-has-failed)');
    check('and Try again starts over', await page.locator('#start').textContent() === 'Begin');
    await leave();
  }
} finally {
  await browser.close();
  if (!given) rmSync(dist, { recursive: true, force: true });
  clearTimeout(watchdog);
}
console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed — screenshots in e2e/shots/`);
process.exit(results.every(Boolean) ? 0 : 1);
