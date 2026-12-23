// What a first visit costs: node e2e/tools/coldstart.mjs <dist> [--mbit=20] [--latency=40] [--browser=chromium|webkit|firefox] [--shots=dir] [--short]
// Serves the production build in <dist> over a slowed line, presses Begin as soon as it can be pressed, watches some of
// the prologue, then runs up the street and looks in on the fort. Prints when each thing could be done and how much had
// been fetched by then, what WebGL holds, and every frame over 50 ms with what it was spent on. Quote `load` with it.
import { mkdirSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openPage } from '../browser.mjs';
import { host } from './host.mjs';

const { values: opt, positionals: [dist] } = parseArgs({
  allowPositionals: true,
  options: {
    mbit: { type: 'string', default: '20' }, latency: { type: 'string', default: '40' }, browser: { type: 'string', default: 'chromium' },
    shots: { type: 'string' }, short: { type: 'boolean', default: false },
  },
});
const WAIT = 90_000;
const site = await host(resolve(dist), { mbit: Number(opt.mbit), latency: Number(opt.latency) });
const { browser, page } = await openPage({ width: 1280, height: 720 }, opt.browser);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 200)));
await page.addInitScript({ path: join(import.meta.dirname, 'watchGraphics.js') });
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
const shot = (name) => opt.shots && page.screenshot({ path: join(opt.shots, `${opt.browser}-${name}.png`) });
const mark = (name) => page.waitForFunction((n) => window.__watch.marks[n], name, { timeout: WAIT, polling: 50 });
const phases = [];
const phase = async (name) => phases.push({ name, at: await page.evaluate(() => Math.round(performance.now())), graphics: await page.evaluate(() => window.__watch.memory()) });

await page.goto(site.url, { waitUntil: 'commit' });
await mark('title');
await shot('1-title');
await mark('begin');
await phase('begin');
await page.click('#start');
await mark('prologue');
await phase('prologue');
await shot('2-prologue');
await page.waitForTimeout(opt.short ? 2_000 : 12_000);
await shot('3-prologue');
await page.keyboard.press('Escape');
await mark('play');
await phase('street');
await page.evaluate(() => {
  for (const g of window.__khanjar.mission.guards) {
    const update = g.update.bind(g);
    g.update = (dt, sighting) => update(dt, { ...sighting, watching: false });
  }
});
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('KeyW');
await page.waitForTimeout(opt.short ? 4_000 : 14_000);
await page.keyboard.up('KeyW');
await page.keyboard.up('ShiftLeft');
await shot('4-street');
if (!opt.short) {
  for (const [name, at] of [['road', [-40, 0, -2]], ['ward', [-98, 0, -3]], ['palace', [-130, 0, 3]]]) {
    await phase(name);
    await page.evaluate((spot) => window.__khanjar.player.teleport(...spot, -Math.PI / 2), at);
    await page.waitForTimeout(6_000);
    await shot(`5-${name}`);
  }
}
await phase('end');

const { marks, frames, origin } = await page.evaluate(() => ({ marks: window.__watch.marks, frames: window.__watch.frames, origin: performance.timeOrigin }));
const mb = (bytes) => +(bytes / 1e6).toFixed(2);
const during = (from, to) => frames.filter((f) => f.ms > 50 && f.at >= from && f.at < to);
console.log(JSON.stringify({ browser: opt.browser, mbit: opt.mbit, load: +loadavg()[0].toFixed(1) }));
for (const [name, ms] of Object.entries(marks)) console.log(`${name.padEnd(9)} ${(ms / 1000).toFixed(2)} s  ${mb(site.bytesBy(origin + ms))} MB`);
console.log(`total     ${mb(site.bytesBy(Date.now()))} MB in ${site.sent.length} requests`);
for (const [i, { name, at, graphics: { largest, ...sums } }] of phases.entries()) {
  const slow = during(at, phases[i + 1]?.at ?? Infinity);
  console.log(`${name}: graphics MB ${JSON.stringify(sums)}; ${slow.length} frames over 50 ms`);
  for (const f of slow) console.log(`   ${JSON.stringify(f)}`);
}
console.log('largest textures', phases.at(-1).graphics.largest.join(' | '));
console.log('errors', JSON.stringify([...new Set(errors)].slice(0, 12)));
await browser.close();
await site.close();
