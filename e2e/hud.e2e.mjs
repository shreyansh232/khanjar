// What the HUD keeps readable and explains, end to end. Run: node e2e/hud.e2e.mjs
import { bootGame } from './harness.mjs';

const game = await bootGame({ limit: 90 });
const { check, page, run } = game;
page.setDefaultTimeout(10_000);
let failed = 1;

/** Whether any two of the three things along the top lie over one another. */
const overlaps = () => run(() => {
  const boxes = ['.kh-objective', '.kh-gaze', '.kh-minimap'].map((s) => document.querySelector(s).getBoundingClientRect());
  return boxes.some((a, i) => boxes.some((b, j) => i < j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
});

try {
  await game.begin();
  await game.setInvulnerable(true);
  await game.waitGame(0.5);

  const crowded = [];
  for (const [width, height] of [[700, 1000], [1024, 768], [1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await game.waitGame(0.3);
    if (await overlaps()) crowded.push(`${width}x${height}`);
    await game.shot(`h01-hud-${width}.png`);
  }
  check('the contract, gaze meter and map keep apart at every window size', crowded.length === 0, crowded);

  // Being spotted is explained, and once he is out of sight a mark stays where they last had him.
  await page.setViewportSize({ width: 1280, height: 720 });
  await game.setInvulnerable(true, { blind: false });
  await run(() => {
    const { player, mission } = window.__khanjar;
    const g = mission.guards[0];
    player.teleport(g.position.x + Math.sin(g.facing) * 5, 0, g.position.z + Math.cos(g.facing) * 5, 0);
  });
  const told = await page.waitForFunction(() => /spotted|recognised/i.test(document.querySelector('.kh-toast:not(.kh-hidden)')?.textContent ?? ''), null, { timeout: 20_000 })
    .then(() => true, () => false);
  check('being spotted says why', told, await page.locator('.kh-toast').textContent());
  const seenAt = await game.player();
  await game.teleport(-150, 0, 30);
  const marked = await page.waitForSelector('.kh-lastseen:not(.kh-hidden)', { timeout: 20_000 }).then(() => true, () => false);
  const off = await run(async (spot) => {
    const { huntTrail } = await import('/src/ai/trail.ts');
    const at = huntTrail(window.__khanjar.mission.guards.map((g) => g.trail));
    return at && Math.hypot(at.x - spot.x, at.z - spot.z);
  }, seenAt);
  await game.shot('h02-last-seen.png');
  check('once out of sight, a mark stays where they last saw him', marked && off !== null && off < 6, { marked, off });

  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  failed = 0;
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  failed = (await game.finish()) || failed;
  process.exit(failed ? 1 : 0);
}
