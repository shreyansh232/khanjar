// The camera work of the scenes: Rai Mukund's last words are staged all over the fort and the city, and in every shot
// the faces it is about must be in the frame with nothing in the way; in the other scenes everybody must be drawn.
// Run with `node e2e/cameras.e2e.mjs`; set SHEET=<folder> to save a picture of every shot for the contact sheet.
import { bootGame } from './harness.mjs';

/** Places a chase or a clever player could bring him down: tight rooms, stairs, wall walks, roofs, the open street. */
const PLACES = {
  hall: [-136.6, 0, -16], desk: [-156, 0, 21], chest: [-161.2, 0, 23.6], arcade: [-152, 0, 12.8], fountain: [-143.5, 0, 4], innerGate: [-127, 0, 0],
  passage: [-127, 0, 7], outerGate: [-74, 0, 0], cells: [-82.6, 0, -16.6], wallWalk: [-100, 14, 28.4], southWalk: [-120, 14, -28.4],
  culvert: [-103.5, 0, -26], ward: [-106, 0, -9.5], magazine: [-116, 0, 11.6], palaceRoof: [-140, 7.7, 20], street: [0, 0, -10],
  safehouse: [20.5, 7, 32.5],
};
/** Who the subtitle names, by the names the camera has for them. */
const VOICES = { Arman: 'arman', 'Rai Mukund': 'mark' };
const OWED = { falling: ['mark'], both: ['mark', 'arman'], mark: ['mark'], arman: ['arman'] };
const SHEET = process.env.SHEET;
/** No scene may hold the suite up longer than this, ms; one that is photographed runs slower and stops for every picture. */
const SCENE_LIMIT = SHEET ? 75_000 : 25_000;

const game = await bootGame({ cutscenes: true });
const { page, run, check } = game;

/**
 * Who each shot of his last words has to show: the one who speaks in it, or both, each with his whole head. In the first
 * Rai Mukund is still falling and only has to stay in the picture. `unseen`: the talk of a man who never saw who struck.
 */
const lastWordsShots = (unseen) => run(async (unseen) => {
  const { lastWords } = await import('/src/story/scripts/lastWords.ts');
  return ['falling', ...lastWords(unseen).map((spoken) => spoken.on)];
}, unseen);

/**
 * Plays the last words at a place and reports how each shot framed its faces, at its start and near its end. He is
 * struck from behind, the way he faces after a reset, or from in `front`.
 */
async function film(place, [x, y, z], how = 'strike', front = false) {
  await run(async ({ x, y, z, how, front }) => {
    const { player, mission, story, collision } = window.__khanjar;
    const { events } = await import('/src/core/events.ts');
    const { sightAround, faceOf, headless, onShow, pastOthers } = await import('/e2e/tools/sightline.ts');
    if (story.playing) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    // Mukund is at home only to a man with the clerk's pass, whose own scene is not being filmed.
    mission.trail.restore({ ...mission.trail.snapshot(), taken: true });
    if (!story.seen.includes('seal')) story.seen.push('seal');
    mission.target.reset();
    mission.target.present = true;
    mission.target.character.setLimbTargets(null); // as the frame he is struck in leaves him: off his seat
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
    const bodies = { arman: player.character.root, mark: mission.target.character.root };
    /** Who can be seen in the picture without his head. */
    const beheaded = (camera) => Object.keys(bodies).filter((id) => headless(bodies[id], camera).some((part) => clearSight(camera, part) > 0));
    /** A face as the lens really has it. What the camera reckons with (`seen`) is too rough to judge it by: his own turban may count as before his brow. */
    const look = (face, camera, cast) => {
      const { root } = cast.get(face.id);
      const others = [...cast.values()].map((p) => p.root).filter((body) => body !== root && onShow(body));
      const clear = onShow(root) ? Math.min(clearSight(camera, face.at), pastOthers(others, camera, face.at)) : 0;
      return { ...face, clear, ...faceOf(root, camera) };
    };
    const watch = () => {
      const { story: s, camera } = window.__khanjar;
      if (s.playing !== 'kill') { if (window.__film.length) window.__filmed = true; else requestAnimationFrame(watch); return; }
      const log = (window.__film[s.shot] ??= { first: null, last: null });
      // Every face is judged on a shot's first frame, then on every third: the second opinion is not cheap.
      if (!log.first || frame++ % 3 === 0) {
        const view = s.framing.map((f) => look(f, camera, s.cast));
        log.first ??= view;
        log.last = view;
        const voice = document.querySelector('.kh-subtitle:not(.kh-hidden) .kh-speaker')?.textContent;
        if (voice) log.voices = [...new Set([...(log.voices ?? []), voice])];
        log.beheaded = [...new Set([...(log.beheaded ?? []), ...beheaded(camera)])];
      }
      requestAnimationFrame(watch);
    };
    window.__filmed = false;
    // He has stood there a moment, as he always has in play: the last place's fall is over.
    const { character } = mission.target;
    character.play('idle', { fade: 0 });
    character.update(1 / 60);
    mission.target.lieFacing(front ? turn : turn + Math.PI);
    mission.target.kill();
    mission.target.flinch({ x: -Math.sin(turn), z: -Math.cos(turn) }, 1.5); // the blow drives him away from Arman, as in play
    events.emit('kill', { at: { x, y: floor, z }, victim: 'target', stealth: true, how, weapon: 'khanjar', streak: 0 });
    requestAnimationFrame(watch);
  }, { x, y, z, how, front });
  await run((speed) => { window.__khanjar.timeScale = speed; }, SHEET ? 2 : 10);
  if (SHEET) await photograph(place);
  const done = await page.waitForFunction(() => window.__filmed, null, { timeout: SCENE_LIMIT }).then(() => true, () => false);
  await run(() => { window.__khanjar.timeScale = 1; });
  return done ? run(() => window.__film) : [];
}

/** One picture from the middle of each shot, for at most `SCENE_LIMIT`. */
async function photograph(place) {
  const until = Date.now() + SCENE_LIMIT;
  let taken = -1;
  while (Date.now() < until) {
    const { shot, over } = await run(() => ({ shot: window.__khanjar.story.shot, over: window.__filmed }));
    if (over) return;
    if (shot > taken) {
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${SHEET}/kill-${place}-${shot}.jpg`, type: 'jpeg', quality: 70 });
      taken = shot;
    } else await page.waitForTimeout(40);
  }
}

/** In a picture of more than one, somebody else has the words. */
const listens = ({ last, voices = [] }, id) => last.length > 1 && voices.length > 0 && !voices.some((name) => VOICES[name] === id);

/** `owed`: whose face each shot must show (see lastWordsShots). */
function judge(name, film, owed) {
  const unseen = [...film].flatMap((shot, i) => (shot ? [] : [`shot ${i} went by without a frame`]));
  if (film.length !== owed.length) unseen.push(`${film.length} shots instead of ${owed.length}`);
  owed.forEach((who, i) => {
    const missing = film[i] ? OWED[who].filter((id) => ![film[i].first, film[i].last].every((faces) => faces.some((f) => f.id === id))) : [];
    if (missing.length) unseen.push(`shot ${i} does not show ${missing.join(' and ')}`);
  });
  const views = film.flatMap((shot, i) => !shot ? [] : [shot.first, shot.last].flatMap((faces) => (faces ?? []).map((f) => ({ shot: i, ...f }))));
  const bad = views.filter((f) => {
    if (owed[f.shot] === 'falling') return f.id === 'mark' && Math.max(Math.abs(f.x), Math.abs(f.y)) > 0.95;
    // He lies on his back, however he fell.
    if (f.id === 'mark' && f.sky < 0.5) return true;
    // Nobody speaks from under his turban or from behind his shawl. Whoever only listens, in a picture of both, may look away.
    if (!listens(film[f.shot], f.id) && (f.eyes < 0.5 || f.mouth < 0.8)) return true;
    return !f.inFrame || f.clear < 0.8;
  }).map((f) => `shot ${f.shot} ${f.id} x ${f.x.toFixed(2)} y ${f.y.toFixed(2)} seen ${f.seen} clear ${f.clear} sky ${f.sky.toFixed(2)} eyes ${f.eyes.toFixed(2)} mouth ${f.mouth.toFixed(2)}`);
  bad.unshift(...unseen);
  film.forEach((shot, i) => {
    if (!shot) return;
    // In a close-up the other one's knee may be in the picture; in a picture of both nobody goes without his head.
    if (shot.beheaded.length && owed[i] === 'both') bad.push(`shot ${i} has ${shot.beheaded.join(' and ')} in it without a head`);
  });
  check(name, views.length > 6 && bad.length === 0, bad.length ? bad.slice(0, 4).join('; ') : `${film.length} shots, ${views.length} faces checked`);
}

/** Said over a picture without the one who says it, on purpose. A line that is not here has to have its speaker in the picture. */
const UNSEEN_VOICES = new Set([
  // Over the pass and its seal, and over the city.
  'Arman: For eleven years, my father’s seal opened every gate in Agra.',
  'Arman: Then one night he sent his men home, and asked me to walk with him.',
  // The naib-kotwal's answer is heard on the boy's face.
  'Ghazanfar, the naib-kotwal: There is now.',
  // Over the road to the qila, and down into play.
  'Dayaram: He is in the qila until dark. Nobody goes in without his paper.',
  'Dayaram: I want the book. The man is between you and your father.',
  // What the pigeon sees is Arman's to say.
  'Arman: The gate. Porters, in and out, until dark.', 'Arman: A drain, under the south wall.',
  'Arman: The palace. And a hole in its roof.', 'Arman: The north wall. One man walks it, slowly.',
]);
/** An evening with everything done, and one with nothing: the ending has other people and other words. */
const EVENINGS = {
  full: {
    deeds: ['cells', 'ledger', 'sacks'], overlooked: true, record: { wayIn: 'drain', bystanders: 2, seen: 0 },
    facts: { pass: false, letter: false, nathuMet: true, nathuDead: false },
  },
  bare: {
    deeds: [], overlooked: false, record: { wayIn: 'gate', bystanders: 0, seen: 2 },
    facts: { pass: false, letter: false, nathuMet: false, nathuDead: false },
  },
};

/**
 * Plays a whole scene; everybody in it has to be drawn, and whoever speaks to show his face while he does. His last words
 * are judged above, by whose face every shot owes, and a face that is not drawn is not seen.
 */
async function callTheRoll(scene, evening) {
  await run(async ({ scene, evening }) => {
    const { RollCall } = await import('/e2e/tools/rollCall.ts');
    const { story, player, camera, mission } = window.__khanjar;
    if (evening) {
      for (const [key, value] of Object.entries({ ...evening, deeds: new Set(evening.deeds) })) Object.defineProperty(mission, key, { configurable: true, get: () => value });
      player.teleport(22, 7, 34, 0);
    }
    if (story.playing !== scene) story.play(scene);
    const roll = window.__roll = new RollCall(player.character.root.parent, camera);
    window.__rolled = false;
    const look = () => {
      if (story.playing !== scene) { window.__rolled = true; return; }
      roll.look(story);
      requestAnimationFrame(look);
    };
    look();
    window.__khanjar.timeScale = 5;
  }, { scene, evening });
  const done = await page.waitForFunction(() => window.__rolled, null, { timeout: 150_000 }).then(() => true, () => false);
  const { missing, faceless, heard } = await run(() => {
    window.__khanjar.timeScale = 1;
    return { missing: [...window.__roll.missing], faceless: window.__roll.faceless(), heard: window.__roll.heard };
  });
  const bad = [...missing.map((who) => `${who} is not drawn`), ...faceless.filter(({ line }) => !UNSEEN_VOICES.has(line)).map(({ line, showing }) => `${showing} while "${line}"`)];
  const name = `${scene}${evening ? `, ${evening.deeds.length ? 'everything' : 'nothing'} done` : ''}: everybody is drawn, and whoever speaks shows his face`;
  check(name, done && heard > 3 && bad.length === 0, bad.length ? bad.join('; ') : `${heard} lines`);
}

try {
  await game.begin();
  await page.waitForFunction(() => window.__khanjar.story.playing === 'prologue');
  if (!process.env.ONLY || process.env.ONLY.includes('scenes')) await callTheRoll('prologue');
  else {
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
  }
  await game.setInvulnerable(true);
  const owed = { strike: await lastWordsShots(false), drop: await lastWordsShots(true) };
  for (const [place, at] of Object.entries(PLACES)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(place)) continue;
    const how = place === 'desk' ? 'drop' : 'strike';
    judge(`last words at the ${place}: whoever speaks in frame and in clear view`, await film(place, at, how), owed[how]);
    if (place === 'desk') for (const front of [false, true]) {
      judge(`last words at the desk, struck from ${front ? 'in front' : 'behind'}: on his back, his face to be seen`, await film(`desk-${front ? 'front' : 'behind'}`, at, 'strike', front), owed.strike);
    }
  }
  if (!process.env.ONLY || process.env.ONLY.includes('scenes')) {
    await callTheRoll('pigeon');
    for (const evening of Object.values(EVENINGS)) await callTheRoll('ending', evening);
  }
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  process.exit((await game.finish()) ? 1 : 0);
}
