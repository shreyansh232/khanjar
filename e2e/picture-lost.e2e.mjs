// The graphics card drops the picture, as it may at any time: the game says so, opens again, and he goes on from his
// last checkpoint with what he knew. Run: node e2e/picture-lost.e2e.mjs
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPage, startServer } from './browser.mjs';

const SHOTS = join(import.meta.dirname, 'shots');
mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, info = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`);
};
const watchdog = setTimeout(() => { console.log('FAIL suite ran past its 170 s limit'); process.exit(1); }, 170_000);

const server = await startServer({ watch: false });
const { browser, page } = await openPage({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ready = () => page.waitForFunction(() => document.body?.dataset.ready === 'true', null, { timeout: 90_000 });
const lose = () => page.evaluate(() => {
  window.thisPage = true;
  window.__khanjar.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();
});
const opensAgain = () => page.waitForFunction(() => !window.thisPage, null, { timeout: 30_000 }).then(() => true, () => false);
const state = () => page.evaluate(() => {
  const { player, mission, story } = window.__khanjar;
  const { x, y, z } = player.position;
  return {
    at: [x, y, z].map((v) => +v.toFixed(1)), state: mission.state, step: mission.step, checkpoint: mission.checkpoint,
    flown: mission.overlooked, seen: story.seen, playing: story.playing, dead: !mission.target.alive,
  };
});

try {
  await page.goto(server.url);
  await ready();
  await lose();
  await page.waitForFunction(() => /graphics card/.test(document.querySelector('.kh-status')?.textContent));
  check('lost behind the title, the page says so and offers to try again', await page.locator('#start').textContent() === 'Try again');
  await page.click('#start');
  check('and does', await opensAgain());

  await ready();
  await page.evaluate(() => window.__khanjar.story.seen.push('prologue', 'pigeon', 'target'));
  await page.click('#start');
  await page.waitForFunction(() => window.__khanjar.mission.state === 'stalk');
  await page.evaluate(() => window.__khanjar.player.teleport(-100, 0, 0, 1));
  await page.waitForFunction(() => window.__khanjar.mission.checkpoint === 'inside the walls', null, { timeout: 20_000 });
  const before = await state();
  await lose();
  await page.waitForSelector('.kh-picture-lost');
  await page.screenshot({ path: join(SHOTS, 'picture-lost-1.png') });
  check('lost in play, it says so', /graphics card/.test(await page.locator('.kh-picture-lost').textContent()));
  check('and opens again by itself', await opensAgain());
  await ready();
  await page.screenshot({ path: join(SHOTS, 'picture-lost-2-title.png') });
  const said = await page.evaluate(() => [document.querySelector('.kh-status').textContent, document.querySelector('#start').textContent]);
  check('it says where he goes on', /inside the walls/.test(said[0]) && said[1] === 'Go on', said);
  await page.click('#start');
  await page.waitForFunction(() => window.__khanjar.mission.state === 'stalk');
  await page.waitForTimeout(1000);
  const after = await state();
  const moved = Math.hypot(after.at[0] - before.at[0], after.at[2] - before.at[2]);
  check('he is where he was, with nothing told twice', moved < 3 && after.playing === null && after.checkpoint === before.checkpoint && after.flown === before.flown,
    { before, after });
  await page.screenshot({ path: join(SHOTS, 'picture-lost-3-play.png') });

  await page.reload();
  await ready();
  check('a later visit starts at the beginning', await page.locator('#start').textContent() === 'Begin');
  check('no errors', errors.length === 0, errors);
} finally {
  clearTimeout(watchdog);
  await browser.close();
  await server.close();
}
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exitCode = results.every(Boolean) ? 0 : 1;
