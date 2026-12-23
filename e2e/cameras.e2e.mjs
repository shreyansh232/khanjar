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
/** No scene may hold the suite up longer than this, ms. */
const SCENE_LIMIT = 25_000;

const game = await bootGame({ cutscenes: true });
const { page, run, check } = game;

/**
 * Plays `scene` at a place and reports how each shot framed its faces, at its start and near its end. He is struck from
 * behind, the way he walks after a reset, or from in `front`.
 */
async function film(scene, place, [x, y, z], how = 'strike', front = false) {
  await run(async ({ scene, x, y, z, how, front }) => {
    const { player, mission, story, collision } = window.__khanjar;
    const { events } = await import('/src/core/events.ts');
    const { sightAround, faceOf } = await import('/e2e/tools/sightline.ts');
    if (story.playing) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    mission.target.reset();
    const floor = collision.groundAt(x, z, y + 0.3);
    mission.target.position.set(x, floor, z);
    // Arman a step away on open floor, facing him.
    const free = (px, pz) => !collision.colliders.some(({ box }) => px > box.min.x - 0.35 && px < box.max.x + 0.35
      && pz > box.min.z - 0.35 && pz < box.max.z + 0.35 && box.max.y > floor + 0.4 && box.min.y < floor + 1.7);
    const turn = [0, 1, -1, 2, -2, 3, -3, 4].map((k) => (k * Math.PI) / 4).find((a) => free(x + Math.sin(a), z + Math.cos(a))) ?? 0;
    player.teleport(x + Math.sin(turn), floor, z + Math.cos(turn), turn + Math.PI);
    window.__film = [];
    let frame = 0;
    const clearSight = sightAround(player.character.root.parent, mission.target.position.clone());
    // The one listening has no place in a picture of the two who are talking.
    const showsArman = (camera, { character }) => {
      const head = character.root.getObjectByName('Head') ?? character.root;
      const p = head.getWorldPosition(new camera.position.constructor());
      const open = clearSight(camera, p.toArray()) > 0;
      p.project(camera);
      return open && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
    };
    const watch = () => {
      const { story: s, camera } = window.__khanjar;
      if (s.playing !== scene) { if (window.__film.length) window.__filmed = true; else requestAnimationFrame(watch); return; }
      const log = (window.__film[s.shot] ??= { first: null, last: null });
      // Every face is judged on a shot's first frame, then on every third: the second opinion is not cheap.
      if (!log.first || frame++ % 3 === 0) {
        const lies = faceOf(mission.target.character.root, camera);
        const view = s.framing.map((f) => ({ ...f, clear: clearSight(camera, f.at), ...(f.id === 'mark' && lies) }));
        log.first ??= view;
        log.last = view;
        log.intruder ||= scene === 'target' && !view.some((f) => f.id === 'arman') && showsArman(camera, player);
      }
      requestAnimationFrame(watch);
    };
    window.__filmed = false;
    if (scene === 'kill') {
      // He has stood there a moment, as he always has in play: the last place's fall is over.
      const { character } = mission.target;
      character.play('idle', { fade: 0 });
      character.update(1 / 60);
      if (front) mission.target.lieFacing(turn);
      else mission.target.lieFacing(turn + Math.PI);
      mission.target.kill();
      mission.target.flinch({ x: -Math.sin(turn), z: -Math.cos(turn) }, 1.5); // the blow drives him away from Arman, as in play
      events.emit('kill', { at: { x, y: floor, z }, victim: 'target', stealth: true, how, weapon: 'khanjar', streak: 0 });
    } else story.play('target');
    requestAnimationFrame(watch);
  }, { scene, x, y, z, how, front });
  await run((speed) => { window.__khanjar.timeScale = speed; }, SHEET ? 2 : 10);
  if (SHEET) await photograph(scene, place);
  const done = await page.waitForFunction(() => window.__filmed, null, { timeout: SCENE_LIMIT }).then(() => true, () => false);
  await run(() => { window.__khanjar.timeScale = 1; });
  return done ? run(() => window.__film) : [];
}

/** One picture from the middle of each shot, for at most `SCENE_LIMIT`. */
async function photograph(scene, place) {
  const until = Date.now() + SCENE_LIMIT;
  let taken = -1;
  while (Date.now() < until) {
    const { shot, over } = await run(() => ({ shot: window.__khanjar.story.shot, over: window.__filmed }));
    if (over) return;
    if (shot > taken) {
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${SHEET}/${scene}-${place}-${shot}.jpg`, type: 'jpeg', quality: 70 });
      taken = shot;
    } else await page.waitForTimeout(40);
  }
}

function judge(name, film) {
  const views = film.flatMap((shot, i) => [shot.first, shot.last].flatMap((faces) => (faces ?? []).map((f) => ({ shot: i, ...f }))));
  const bad = views.filter((f) => {
    // He is still falling in the first shot of his last words: that one must only keep him in the picture.
    if (name.startsWith('last words') && f.shot === 0) return f.id === 'mark' && Math.max(Math.abs(f.x), Math.abs(f.y)) > 0.95;
    // From the second shot on he lies on his back, however he fell, and what he says does not come from under a turban.
    if (name.startsWith('last words') && f.id === 'mark' && (f.sky < 0.5 || f.mouth < 0.5)) return true;
    return !f.inFrame || f.clear < 0.8 || f.seen < 0.8;
  }).map((f) => `shot ${f.shot} ${f.id} x ${f.x.toFixed(2)} y ${f.y.toFixed(2)} seen ${f.seen} clear ${f.clear}${f.id === 'mark' ? ` sky ${f.sky.toFixed(2)} mouth ${f.mouth.toFixed(2)}` : ''}`);
  film.forEach((shot, i) => { if (shot.intruder) bad.push(`shot ${i} has Arman in it`); });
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
    if (place === 'desk') for (const front of [false, true]) {
      judge(`last words at the desk, struck from ${front ? 'in front' : 'behind'}: on his back, his face to be seen`, await film('kill', `desk-${front ? 'front' : 'behind'}`, at, 'strike', front));
    }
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
