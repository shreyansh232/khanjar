// The course of the first contract, played through: what is asked and taught, the high roof and the pigeon, a lead
// overheard, the way in, the checkpoint, the qila waking outward from the body, dying and going on, the last page.
// Run: node e2e/flow.e2e.mjs
import { bootGame } from './harness.mjs';
import { leaveFor } from './tools/leave.mjs';

const game = await bootGame();
const { check, page, run } = game;
const LOSE_SECONDS = await game.table('/src/game/huntRules.ts', 'LOSE_SECONDS');
const NORTH = 0;
const SOUTH = Math.PI;
const WEST = -Math.PI / 2;

const at = (x, y, z, yaw = NORTH) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
/** What the page says now: the step, the lesson, the overheard line, the toast, the offered action. */
const said = () => run(() => {
  const text = (selector) => {
    const el = document.querySelector(selector);
    return el && !el.closest('.kh-hidden') && !el.classList.contains('kh-hidden') ? el.textContent.trim() : null;
  };
  const { mission } = window.__khanjar;
  return {
    step: mission.step, objective: text('.kh-objective p'), lesson: text('.kh-lesson'), heard: text('.kh-overheard'), toast: text('.kh-toast'),
    action: text('.kh-action'), checkpoint: mission.checkpoint, record: mission.record,
  };
});
/** Waits (game time) until `pred(said())` holds; returns the last reading. */
async function hear(pred, seconds) {
  const end = (await game.gameTime()) + seconds;
  let now = await said();
  while (!pred(now) && (await game.gameTime()) < end) { await page.waitForTimeout(30); now = await said(); }
  return now;
}
const speed = (n) => run((n) => { window.__khanjar.timeScale = n; }, n);
const alerted = () => run(() => {
  const live = window.__khanjar.mission.guards.filter((g) => g.alive);
  return { live: live.length, awake: live.filter((g) => g.state !== 'patrol').length };
});

const removeCaptain = () => run(async () => {
  const { FORT_PLAN } = await import('/src/world/fortPlan.ts');
  const [x, z] = FORT_PLAN.patrols.find((p) => p.captain).points[0];
  const away = (g) => Math.hypot(g.position.x - x, g.position.z - z);
  [...window.__khanjar.mission.guards].sort((a, b) => away(a) - away(b))[0].kill();
});

try {
  await game.begin();
  await game.setInvulnerable(true);
  await game.waitGame(0.4);

  // --- The bazaar: one thing to do, and one thing at a time to learn ------------------------------------------------
  const start = await said();
  check('the contract opens with somewhere to go: the high roof over the qila', start.step === 'overlook' && /high roof/.test(start.objective ?? ''), start);
  check('the first lesson is how to walk', /Walk/.test(start.lesson ?? ''), start.lesson);
  await game.shot('f01-opening.png');
  await game.holdUntil(['KeyW'], (s) => s.z > -30, 8);
  const walked = await hear((s) => !/The mouse looks/.test(s.lesson ?? ''), 2);
  check('having walked, he is not told how to again', !/The mouse looks/.test(walked.lesson ?? ''), walked.lesson);

  // --- The high roof -------------------------------------------------------------------------------------------------
  const freerun = ['ShiftLeft', 'Space', 'KeyW'];
  await at(-2.6, 0, -32, WEST);
  await game.waitGame(0.3);
  const first = await game.holdUntil(freerun, (s) => s.onRoof && s.y > 5.8, 12);
  check('the marked wall climbs to the first roof', first.onRoof && first.y > 5.8, first);
  await at(-9, 6, -33, NORTH);
  await game.waitGame(0.3);
  const second = await game.holdUntil(freerun, (s) => s.z > -24 && s.y > 6.8 && s.mode === 'ground', 8);
  await at(-7, 7, -21, WEST);
  await game.waitGame(0.3);
  const top = await game.holdUntil(freerun, (s) => s.x < -18 && s.y > 7.8 && s.mode === 'ground', 8);
  check('two leaps over the alleys lead to the high roof', second.y > 6.8 && top.x < -18 && top.y > 7.8, { second, top });
  const arrived = await hear((s) => s.step === 'pigeon', 2);
  const marker = await run(() => document.querySelector('.kh-safehouse:not(.kh-hidden) .kh-marker-label')?.textContent ?? null);
  check('on the high roof the thing to do is let the pigeon go, and the mark is on its basket', /Let the pigeon go\. Its basket is by the edge\./.test(arrived.objective ?? '') && /Let the pigeon go/.test(marker ?? ''), { arrived, marker });
  await at(-26, 8, -21.4, NORTH);
  const offer = await hear((s) => /pigeon/i.test(s.action ?? ''), 2);
  await game.shot('f02-overlook.png');
  check('the basket on the roof offers the pigeon', /pigeon/i.test(offer.action ?? ''), offer.action);
  await page.keyboard.press('KeyE');
  const flown = await hear((s) => s.step === 'clerk', 2);
  check('what she sees moves the contract on, to the man who writes the passes', flown.step === 'clerk' && /clerk writes the passes/.test(flown.objective ?? ''), flown);
  await game.waitGame(2.4);
  check('a quiet moment on the roof is kept as a checkpoint', (await said()).checkpoint === 'the high roof', await said());

  // --- The clerk’s pass, taken the short way: following him has a suite of its own (clerk.e2e) ------------------------------
  await run(() => {
    const { mission, player } = window.__khanjar;
    const { body } = mission.trail.kesho;
    body.kill();
    player.teleport(body.position.x + 1, 0, body.position.z, -Math.PI / 2);
  });
  await game.waitGame(0.4);
  await page.keyboard.press('KeyE');
  const carrying = await hear((s) => s.step === 'approach', 4);
  check('with the pass off the clerk, the west road', carrying.step === 'approach' && /west road/.test(carrying.objective ?? ''), carrying);

  // --- The maidan: something overheard --------------------------------------------------------------------------------
  await at(-56.5, 0, 11, Math.PI / -3);
  const line = await hear((s) => s.heard, 3);
  await game.shot('f03-overheard.png');
  check('two men talking are overheard, by name, a line at a time', /gunner|friend/i.test(line.heard ?? ''), line.heard);
  check('the maidan asks for a way in', line.step === 'enter', line.objective);
  await speed(4);
  const learned = await hear((s) => /postern key/.test(s.toast ?? ''), 24);
  await speed(1);
  check('the line that matters is noted: who carries the postern key', /postern key/.test(learned.toast ?? '') && learned.record.leads === 1, { toast: learned.toast, leads: learned.record.leads });
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
  await game.waitGame(0.6);
  const running = await said();
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  check('nobody talks beside a man who is running', running.heard === null, running.heard);

  // --- In by the drain --------------------------------------------------------------------------------------------------
  await at(-103.5, 0, -33, NORTH);
  await game.waitGame(0.3);
  await game.holdUntil(['KeyW'], (s) => s.z > -24.5, 9);
  const inside = await hear((s) => s.step === 'cart', 2);
  check('coming in by the drain is noticed, and the cart is next', inside.step === 'cart' && /cart/.test(inside.objective ?? '') && inside.record.wayIn === 'drain', inside);
  await game.waitGame(2.6);
  check('inside the walls is kept as a checkpoint', (await said()).checkpoint === 'inside the walls', await said());

  // --- The kill: the qila wakes outward from the body -----------------------------------------------------------------
  await run(() => {
    window.__drums = 0;
    const { x, y, z } = window.__khanjar.mission.target.position;
    window.__khanjar.player.teleport(x, y, z - 1, 0); // behind him: he sits in the dark hall, facing north
    return import('/src/core/events.ts').then(({ events }) => events.on('sceneCue', ({ sound }) => { if (sound === 'drum') window.__drums++; }));
  });
  await game.waitGame(0.2);
  await page.keyboard.press('KeyE');
  await game.waitState('escape', 4000);
  await run(() => {
    // Everyone who has ever been roused since the kill: a man who finds nothing goes back to his post.
    window.__woken = new Set();
    window.__watch = setInterval(() => window.__khanjar.mission.guards.forEach((g) => { if (g.state === 'alert' || g.state === 'search') window.__woken.add(g); }), 30);
  });
  await game.waitGame(0.5);
  const atOnce = await alerted();
  const after = await said();
  check('he is dead, and the thing to do is get out', after.step === 'getOut' && /Get out/.test(after.objective ?? ''), after.objective);
  check('the qila does not know all at once', atOnce.awake < atOnce.live / 2, atOnce);
  await speed(4);
  const wave = [];
  for (let i = 0; i < 8; i++) { await game.waitGame(6); wave.push(await run(() => window.__woken.size)); }
  await speed(1);
  const drums = await run(() => window.__drums);
  check('word spreads until the whole garrison is looking, under the drum', wave.at(-1) === atOnce.live && wave[0] < wave.at(-1) && drums >= 3, { atOnce, wave, drums });
  await game.shot('f04-roused.png');
  // A mark is written only while it is in view, so he looks all the way round and each view is read by itself.
  const views = await run(async () => {
    const { player } = window.__khanjar;
    const seen = [];
    for (let i = 0; i < 8; i++) {
      player.camera.yaw = (i * Math.PI) / 4;
      player.camera.snap(player.position);
      for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      seen.push([...document.querySelectorAll('.kh-opportunity:not(.kh-hidden)')].map((el) => el.textContent.replace(/[\d.]+ ?m\b/, '').trim()));
    }
    return seen;
  });
  const pinned = [...new Set(views.flat().filter((text) => /quiet/.test(text)))];
  check('the pigeon he sent up marks the quietest way out, and only one', pinned.length === 1 && /The (gate|drain), quiet/.test(pinned[0]), pinned);
  const drains = Math.max(...views.map((view) => view.filter((text) => /drain/i.test(text)).length));
  check('the drain is marked once, not twice over itself', drains === 1, views);

  // --- Falling, and going on ----------------------------------------------------------------------------------------------
  await run(() => { window.__khanjar.player.kill = window.__realKill; window.__khanjar.player.kill(); });
  await game.waitState('failed', 4000);
  await game.waitGame(1.2);
  const offered = await run(() => document.querySelector('#resume')?.textContent ?? '');
  await game.shot('f05-fallen.png');
  check('a fallen man may go on from the last quiet moment', /Go on from Mukund’s side/.test(offered), offered);
  await page.click('#resume');
  await game.waitState('escape', 4000);
  await game.waitGame(0.3);
  const again = { ...(await said()), at: await game.player(), alive: await run(() => window.__khanjar.mission.target.alive) };
  check('he is back beside the body, unseen, with his way in and what he heard remembered', again.at.x < -90 && !again.alive && again.record.wayIn === 'drain' && again.record.deaths === 1 && again.record.leads === 1, again);

  // --- Out, and home ----------------------------------------------------------------------------------------------------------
  await game.setInvulnerable(true);
  await at(-103.5, 0, -24, SOUTH);
  await game.waitGame(0.3);
  await game.holdUntil(['KeyW'], (s) => s.z < -32, 9);
  const outside = await hear((s) => s.step === 'home', 2);
  check('outside the walls, the way home is what is left', outside.step === 'home' && /Lose them\. Do not lead them home\./.test(outside.objective ?? ''), outside.objective);
  await at(22, 7.2, 34, NORTH);
  const early = await hear((s) => /Not yet/.test(s.toast ?? ''), 2);
  check('the loft does not count while they may still be behind him', /Not yet\. Do not lead them home\./.test(early.toast ?? '') && (await game.missionState()) === 'escape', early.toast);
  await speed(4);
  await game.waitGame(LOSE_SECONDS + 1);
  await speed(1);
  await game.waitState('complete', 4000);
  await game.waitGame(0.3);
  const page1 = await run(() => ({ title: document.querySelector('.kh-screen[data-ending] .kh-end-title')?.textContent, rows: document.querySelector('.kh-screen[data-ending]')?.textContent }));
  await game.shot('f06-complete.png');
  check('the last page tells how it was done', page1.title === 'The First Name' && /In by\s*the drain/.test(page1.rows) && /Out by\s*the drain/.test(page1.rows) && /Leads overheard\s*1 of 4/.test(page1.rows), page1.rows);

  await page.keyboard.press('KeyR');
  await page.click('#restart').catch(() => undefined);
  await game.waitState('stalk', 4000);
  await game.waitGame(0.3);
  const next = await said();
  check('the second time, he already knows the qila and how to walk', next.step === 'clerk' && !/Walk\./.test(next.lesson ?? ''), next);
  // --- The way out on his own feet: guards see, he can be cut down ------------------------------------------------------
  // Both faults are possible: a fort that is all on him the moment Mukund falls, and one that lets him stroll home.
  for (const [how, witnessed, exit] of [['unseen', false, { x: -66, z: 0 }], ['seen', true, { x: -103.5, z: -33 }]]) {
    await game.restart();
    await game.givePass();
    await game.setInvulnerable(true, { blind: false });
    await removeCaptain(); // he stands in the way out: home.e2e is his
    await run((witnessed) => {
      const { mission: { target, guards }, player } = window.__khanjar;
      const { x, y, z } = target.position;
      const yaw = target.character.root.rotation.y;
      player.teleport(x - Math.sin(yaw), y, z - Math.cos(yaw), yaw);
      const near = guards.filter((g) => g.alive && !g.hasKey && g.archetype !== 'archer').sort((a, b) => a.position.distanceTo(target.position) - b.position.distanceTo(target.position))[0];
      if (witnessed) near.position.set(x + 4, y, z);
    }, witnessed);
    await game.waitGame(0.2);
    await page.keyboard.press('KeyE');
    await game.waitState('escape', 4000);
    await game.setInvulnerable(false);
    const way = await leaveFor(page, exit, { run: 'hunted' });
    const garrison = (await alerted()).live;
    const early = Math.max(...way.after.split(' ').slice(0, 2).map(Number));
    check(`killed ${how}: he is not set upon by everyone at once`, early <= 4 && way.hunters < garrison / 2, { early, most: way.hunters, garrison });
    check(`killed ${how}: someone comes after him, and he can still leave alive without hurrying until then`, way.out && !way.died && way.sights > 0, way);
  }
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  process.exit((await game.finish()) ? 1 : 0);
}
