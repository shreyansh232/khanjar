// The camera work of the scenes that can play anywhere: Rai Mukund's last words and the first meeting are staged all
// over the fort and the city, and in every shot the faces it is about must be in the frame with nothing in the way.
// Run with `node e2e/cameras.e2e.mjs`; set SHEET=<folder> to save a picture of every shot for the contact sheet.
import { bootGame } from './harness.mjs';

/** Places a chase or a clever player could bring him down: tight rooms, stairs, wall walks, roofs, the open street. */
const PLACES = {
  desk: [-156, 0, 21], chest: [-161.2, 0, 23.6], arcade: [-152, 0, 12.8], fountain: [-143.5, 0, 4], innerGate: [-127, 0, 0],
  passage: [-127, 0, 7], outerGate: [-74, 0, 0], cells: [-82.6, 0, -16.6], wallWalk: [-100, 14, 28.4], southWalk: [-120, 14, -28.4],
  culvert: [-103.5, 0, -26], ward: [-106, 0, -9.5], magazine: [-116, 0, 11.6], palaceRoof: [-140, 7.7, 20], street: [0, 0, -10],
  safehouse: [20.5, 7, 32.5],
};
const MEETINGS = ['desk', 'arcade', 'fountain', 'innerGate', 'ward', 'street'];
const SHEET = process.env.SHEET;

const game = await bootGame({ cutscenes: true });
const { page, run, check } = game;

/** Plays `scene` at a place and reports how each shot framed its faces, at its start and near its end. */
async function film(scene, place, [x, y, z], how = 'strike') {
  await run(async ({ scene, x, y, z, how }) => {
    const { player, mission, story, collision } = window.__khanjar;
    const { events } = await import('/src/core/events.ts');
    const { clearSight } = await import('/e2e/tools/sightline.ts');
    if (story.playing) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    mission.target.reset();
    const floor = collision.groundAt(x, z, y + 0.3);
    mission.target.position.set(x, floor, z);
    player.teleport(x + 0.9, floor, z + 0.3, -Math.PI / 2);
    window.__film = [];
    const scenery = player.character.root.parent;
    const watch = () => {
      const { story: s, camera } = window.__khanjar;
      if (s.playing !== scene) { if (window.__film.length) window.__filmed = true; else requestAnimationFrame(watch); return; }
      const log = (window.__film[s.shot] ??= { first: null, last: null });
      const view = s.framing.map((f) => ({ ...f, clear: clearSight(scenery, camera, f.at) }));
      log.first ??= view;
      log.last = view;
      requestAnimationFrame(watch);
    };
    window.__filmed = false;
    if (scene === 'kill') {
      mission.target.kill();
      events.emit('kill', { at: { x, y: floor, z }, victim: 'target', stealth: true, how, weapon: 'khanjar', streak: 0 });
    } else story.play('target');
    requestAnimationFrame(watch);
  }, { scene, x, y, z, how });
  if (SHEET) await photograph(scene, place);
  else await run(() => { window.__khanjar.timeScale = 8; });
  await page.waitForFunction(() => window.__filmed, null, { timeout: 90_000 });
  await run(() => { window.__khanjar.timeScale = 1; });
  return run(() => window.__film);
}

/** One picture from the middle of each shot. */
async function photograph(scene, place) {
  let taken = -1;
  for (;;) {
    const shot = await run(() => window.__khanjar.story.shot);
    if (shot === -1 && taken >= 0) return;
    if (shot > taken) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHEET}/${scene}-${place}-${shot}.jpg`, type: 'jpeg', quality: 70 });
      taken = shot;
    } else await page.waitForTimeout(60);
  }
}

function judge(name, film) {
  const views = film.flatMap((shot, i) => [shot.first, shot.last].flatMap((faces) => (faces ?? []).map((f) => ({ shot: i, ...f }))));
  const bad = views.filter((f) => !f.inFrame || f.clear < 0.8 || f.seen < 0.8)
    .map((f) => `shot ${f.shot} ${f.id} x ${f.x.toFixed(2)} y ${f.y.toFixed(2)} seen ${f.seen} clear ${f.clear}`);
  check(name, views.length > 6 && bad.length === 0, bad.length ? bad.slice(0, 4).join('; ') : `${film.length} shots, ${views.length} faces checked`);
}

try {
  await game.begin();
  await page.waitForFunction(() => window.__khanjar.story.playing === 'prologue');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await game.setInvulnerable(true);
  for (const [place, at] of Object.entries(PLACES)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(place)) continue;
    judge(`last words at the ${place}: every face in frame and in clear view`, await film('kill', place, at, place === 'desk' ? 'drop' : 'strike'));
  }
  for (const place of MEETINGS) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(place)) continue;
    judge(`meeting the mark at the ${place}: every face in frame and in clear view`, await film('target', place, PLACES[place]));
  }
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  process.exit((await game.finish()) ? 1 : 0);
}
