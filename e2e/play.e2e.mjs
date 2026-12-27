// End-to-end: plays the whole V1 mission in headless Chromium and saves screenshots to e2e/shots/.
// Run with `npm run test:e2e`. Exits non-zero if any check fails.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openGame, startServer } from './browser.mjs';

const SHOTS = join(import.meta.dirname, 'shots');
mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, info = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`);
};

const server = await startServer({ watch: false });
// Cutscenes have their own suite (story.e2e.mjs); this one plays straight through.
const { browser, page, errors } = await openGame(`${server.url}?nocutscenes`);
const run = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: join(SHOTS, name), timeout: 60_000 });
const missionState = () => run(() => window.__khanjar.mission.state);
const waitState = (s, ms = 15_000) =>
  page.waitForFunction((s) => window.__khanjar.mission.state === s, s, { timeout: ms }).then(() => true, () => false);
const player = () => run(() => {
  const p = window.__khanjar.player;
  return { x: p.position.x, y: p.position.y, z: p.position.z, mode: p.mode, gait: p.gait, onRoof: p.onRoof };
});
const teleport = (x, y, z) => run(([x, y, z]) => window.__khanjar.player.teleport(x, y, z, 0), [x, y, z]);
/** Game seconds elapsed, summed from the dt the player sees (robust to slow frames). */
const gameTime = () => run(() => window.__gameTime);
async function waitGame(seconds) {
  const end = (await gameTime()) + seconds;
  while ((await gameTime()) < end) await page.waitForTimeout(20);
}
async function until(pred, seconds = 6) {
  const end = (await gameTime()) + seconds;
  let s = await player();
  while (!pred(s) && (await gameTime()) < end) { await page.waitForTimeout(20); s = await player(); }
  return s;
}
/** Steps the simulation in-page, for AI checks that need many seconds of game time. */
const advance = (seconds) => run((seconds) => {
  const { player, mission } = window.__khanjar;
  for (let t = 0; t < seconds; t += 1 / 30) { player.update(1 / 30); mission.update(1 / 30); }
}, seconds);
/** From the south end of the street, how far north he comes with `codes` held for 1.5 s of the game, to the frame: a busy machine would hold them longer. */
async function movedNorth(codes) {
  await teleport(0, 0, -36);
  await waitGame(0.3);
  return run((codes) => new Promise((resolve) => {
    const { position } = window.__khanjar.player;
    const from = position.z;
    const due = window.__gameTime + 1.5;
    const send = (type) => { for (const code of codes) window.dispatchEvent(new KeyboardEvent(type, { code })); };
    const look = () => {
      if (window.__gameTime < due) return requestAnimationFrame(look);
      send('keyup');
      return resolve(position.z - from);
    };
    send('keydown');
    look();
  }), codes);
}
/** Restarting in play takes a held R. */
async function holdRestart() {
  await page.keyboard.down('KeyR');
  await advance(1);
  await page.keyboard.up('KeyR');
}
/** Blows land but cost him nothing; guards still see him, unlike with `setInvulnerable`. */
const setPainless = (on) => run((on) => {
  const { vitals } = window.__khanjar.mission.combat.arena;
  if (on) vitals.hurt = () => vitals.health;
  else delete vitals.hurt;
}, on);
/** Guards can't end the movement checks early while this is on: he can't die, and they neither see nor hear him. */
const setInvulnerable = (on) => run((on) => {
  const { player: p, mission } = window.__khanjar;
  if (on) { window.__realKill = p.kill.bind(p); p.kill = () => undefined; } else p.kill = window.__realKill;
  for (const g of mission.guards) {
    g.__update ??= g.update.bind(g);
    g.update = on ? (dt, sighting) => g.__update(dt, { ...sighting, watching: false }) : g.__update;
    if (on) g.hear = () => undefined; else delete g.hear;
  }
}, on);

try {
  check('title screen shown', (await page.locator('#start').isVisible()) && (await missionState()) === 'title');
  await shot('01-title.png');

  await page.click('#start');
  check('Begin starts the mission', await waitState('stalk'));
  await run(() => {
    const p = window.__khanjar.player;
    const update = p.update.bind(p);
    window.__gameTime = 0;
    p.update = (dt) => { window.__gameTime += dt; update(dt); };
  });
  await setInvulnerable(true);
  await waitGame(1);
  await shot('02-street.png');

  // Movement (camera yaw starts at 0: W = +Z, D = -X).
  const walked = await movedNorth(['KeyW']);
  const ran = await movedNorth(['ShiftLeft', 'KeyW']);
  check('W walks forward', walked > 1.5, `${walked.toFixed(2)} m`);
  check('Shift runs faster', ran > walked * 2, `${ran.toFixed(2)} m`);

  // Climb the east face of building b11 (x = -4, roof 7 m).
  await teleport(-2.5, 0, -17); await waitGame(0.3);
  await page.keyboard.down('KeyD');
  await until((s) => s.x <= -3.6, 3);
  await page.keyboard.down('Space');
  const grabbed = await until((s) => s.mode === 'climb', 2);
  await page.keyboard.up('KeyD');
  await waitGame(0.8);
  await shot('03-climb.png');
  const roof = await until((s) => s.onRoof, 6);
  await page.keyboard.up('Space');
  check('Space grabs a wall', grabbed.mode === 'climb');
  check('climbs onto the roof', roof.onRoof && Math.abs(roof.y - 7) < 0.05, roof);
  await waitGame(0.5);
  await shot('04-rooftop.png');

  // Running jump across the 2 m alley to b01 (roof 8 m).
  await teleport(-8, 7, -20); await waitGame(0.3);
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyD');
  await until((s) => s.x <= -13.4, 4);
  await page.keyboard.press('Space');
  await until((s) => s.x < -16.5 && s.mode === 'ground', 3);
  await page.keyboard.up('KeyD'); await page.keyboard.up('ShiftLeft');
  await waitGame(0.3);
  const landed = await player();
  check('running jump clears the alley', landed.onRoof && Math.abs(landed.y - 8) < 0.05, landed);
  await setInvulnerable(false);

  // Strike: stand behind the target and press E. He sits in the dark hall, for a man with the clerk's pass.
  await run(() => {
    const { trail } = window.__khanjar.mission;
    trail.restore({ ...trail.snapshot(), taken: true });
  });
  await advance(0.05);
  await run(() => {
    const { player, mission } = window.__khanjar;
    const t = mission.target.position;
    player.teleport(t.x, 0, t.z - 1, 0); // behind him: he faces north (+Z)
  });
  await advance(0.05);
  // The prompt refreshes at 10 Hz, so wait for it rather than reading one instant.
  const promptShown = await page.waitForSelector('.kh-prompt:not(.kh-hidden)', { timeout: 1500 }).then(() => true, () => false);
  check('strike prompt in range', promptShown, await run(() => {
    const { mission: m, player: p } = window.__khanjar;
    return { inFight: m.combat.inFight, mode: p.mode, apart: +p.position.distanceTo(m.target.position).toFixed(2), gameTime: +window.__gameTime.toFixed(1) };
  }));
  await page.keyboard.press('KeyE');
  const struck = await waitState('escape');
  check('E kills the target', struck && !(await run(() => window.__khanjar.mission.target.alive)), await run(() => {
    const { mission: m, player: p } = window.__khanjar;
    return { state: m.state, alive: m.target.alive, mode: p.mode, apart: +p.position.distanceTo(m.target.position).toFixed(2) };
  }));
  await page.waitForTimeout(600);
  await shot('05-after-strike.png');

  // Escape to the safehouse roof: it counts once nobody has seen him for as long as the hunt asks.
  await setInvulnerable(true);
  await teleport(22, 7.2, 34);
  await advance(1 + await run(async () => (await import('/src/game/huntRules.ts')).LOSE_SECONDS));
  const reached = await waitState('complete');
  await setInvulnerable(false);
  check('safehouse roof completes the mission', reached, reached ? '' : { state: await missionState(), at: await player() });
  await page.waitForTimeout(700);
  check('complete screen shown', await page.locator('#restart').isVisible());
  await shot('06-complete.png');

  await page.click('#restart');
  check('Restart resets the mission', await waitState('stalk') && await run(() => window.__khanjar.mission.target.alive));

  // Striking anyone: a swing at empty air, then a guard from behind.
  await teleport(0, 0, -38);
  await advance(0.1);
  await page.keyboard.press('KeyE');
  await advance(0.1);
  check('E swings at empty air', (await player()).mode === 'action');
  await advance(1);
  await run(() => {
    const { player, mission } = window.__khanjar;
    const g = mission.guards[2];
    player.teleport(g.position.x - Math.sin(g.facing) * 0.9, 0, g.position.z - Math.cos(g.facing) * 0.9);
    player.yaw = g.facing;
  });
  await advance(0.05);
  await page.keyboard.press('KeyE');
  await advance(1);
  check('E kills a guard', !(await run(() => window.__khanjar.mission.guards[2].alive)));
  await holdRestart();
  check('restart revives the guard', await run(() => window.__khanjar.mission.guards[2].alive));

  // Xbox controller (Gamepad API stubbed): left stick walks, X strikes. Guards ignore the player here:
  // this checks input, and a guard engaging him would put him in fighting stance.
  await setInvulnerable(true);
  await run(() => {
    const button = () => ({ pressed: false, value: 0 });
    window.__pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, button) };
    navigator.getGamepads = () => [window.__pad];
  });
  await teleport(0, 0, -36);
  await advance(0.2);
  // Measure from where he actually stands: a key press still pending from the restart above can
  // replay inside advance() (it skips the frame boundary that clears presses) and move him to spawn.
  const stickStart = await player();
  await run(() => { window.__pad.axes[1] = -1; });
  await waitGame(1.2);
  await run(() => { window.__pad.axes[1] = 0; });
  const stickMoved = await player();
  check('left stick walks', Math.hypot(stickMoved.x - stickStart.x, stickMoved.z - stickStart.z) > 1, stickMoved);
  // Watched on every frame: with long frames a strike can start and end between two samples from out here.
  await run(() => {
    window.__struck = false;
    window.__watching = true;
    const watch = () => {
      window.__struck ||= window.__khanjar.player.mode === 'action';
      if (window.__watching) requestAnimationFrame(watch);
    };
    window.__pad.buttons[2] = { pressed: true, value: 1 };
    requestAnimationFrame(watch);
  });
  await waitGame(0.15);
  await run(() => { window.__pad.buttons[2] = { pressed: false, value: 0 }; });
  await waitGame(0.5);
  check('X strikes', await run(() => { window.__watching = false; return window.__struck; }));
  await run(() => { navigator.getGamepads = () => []; });
  await setInvulnerable(false);
  await waitGame(1);
  await holdRestart();

  // Blending in a chatting group.
  await teleport(-3.5, 0, 13);
  await advance(0.6);
  check('blended in a crowd group', await run(() => window.__khanjar.mission.blended));
  await page.waitForTimeout(300);
  await shot('07-blended.png');

  // Detection: stand idle right in front of guard 0 on open ground until caught (farther off he is a passer-by).
  // He only stands there: with time enough, on a busy machine, the guard would kill him before the last check.
  await setPainless(true);
  const placeInFront = () => run(() => {
    const { player, mission } = window.__khanjar;
    const g = mission.guards[0];
    player.teleport(g.position.x + Math.sin(g.facing) * 3, 0, g.position.z + Math.cos(g.facing) * 3);
  });
  for (let i = 0; i < 12; i++) {
    await placeInFront(); await advance(0.3);
    if (!(await run(() => window.__khanjar.mission.blended))) break;
  }
  await placeInFront();
  const before = await run(() => window.__khanjar.mission.guards[0].detection);
  await advance(1.5);
  const after = await run(() => window.__khanjar.mission.guards[0].detection);
  check('guard detection rises in plain sight', after > before, `${before.toFixed(2)} -> ${after.toFixed(2)}`);
  const alerted = () => run(() => window.__khanjar.mission.guards.some((g) => g.state === 'alert'));
  // The street watch is slow to mind a man who only stands there.
  for (let i = 0; i < 60 && !(await alerted()); i++) await advance(0.2);
  check('guard becomes alerted', await alerted());
  await page.waitForTimeout(300);
  await shot('08-hunted.png');
  // No arrest any more: the guard closes in and fights (dying in a fight is covered by combat.e2e.mjs).
  await advance(3);
  const engaged = await run(() => {
    const { mission } = window.__khanjar;
    return { fight: mission.combat.inFight, guard: mission.guards[0].engaged, state: mission.state };
  });
  check('an alerted guard closes in and fights instead of arresting', engaged.fight && engaged.guard && engaged.state === 'stalk',
    engaged);
  // Tapped in the page, three frames long: sent from here it can last as long as a hold on a busy machine.
  const tapped = await run(() => new Promise((done) => {
    const { mission } = window.__khanjar;
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyR' }));
    const before = mission.combat.inFight;
    let frames = 0;
    const next = () => {
      frames += 1;
      if (frames === 3) key('keyup');
      if (frames < 20) requestAnimationFrame(next);
      else done({ before, after: mission.combat.inFight });
    };
    key('keydown');
    requestAnimationFrame(next);
  }));
  check('a tap of R does not restart', tapped.before && tapped.after, tapped);
  await setPainless(false);
  await page.waitForTimeout(700);
  await shot('09-fight.png');

  await holdRestart();
  check('held R restarts and ends the fight', await waitState('stalk', 5000) && !(await run(() => window.__khanjar.mission.combat.inFight)));

  // A body left lying is found: the finder cries out and searches round it, without knowing where the killer is.
  await run(async () => {
    const { events } = await import('/src/core/events.ts');
    window.__causes = [];
    events.on('alert', ({ cause }) => window.__causes.push(cause));
    const { player, mission } = window.__khanjar;
    // Nobody but the victim about, so no one sees him fall.
    mission.guards.forEach((g, i) => { if (i !== 2) { g.position.set(300 + i * 3, 0, 300); g.__real ??= g.update; g.update = () => undefined; } });
    const g = mission.guards[2];
    player.teleport(g.position.x - Math.sin(g.facing) * 0.9, 0, g.position.z - Math.cos(g.facing) * 0.9);
    player.yaw = g.facing;
  });
  await advance(0.05);
  await page.keyboard.press('KeyE');
  await advance(1);
  await teleport(0, 0, -40);
  await run(() => {
    const { collision, mission } = window.__khanjar;
    const body = mission.guards[2].position;
    const finder = mission.guards[1];
    finder.update = finder.__real;
    window.__causes.length = 0;
    const eye = body.clone();
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      finder.position.set(body.x + Math.sin(angle) * 8, 0, body.z + Math.cos(angle) * 8);
      eye.copy(finder.position).y += 1.6;
      // In the open: from inside a house the walls round him do not count against his line of sight.
      const indoors = collision.colliders.some(({ box }) => box.clone().expandByScalar(0.3).containsPoint(eye));
      if (!indoors && collision.lineOfSight(eye, body.clone().setY(0.5))) break;
    }
    finder.faceToward(body, 100);
    // He stands a moment, or he can turn back to his round before anyone has looked for him.
    finder.act = () => undefined;
  });
  await advance(0.6);
  await run(() => delete window.__khanjar.mission.guards[1].act);
  const reported = await page.waitForFunction(() => window.__causes.includes('body'), null, { timeout: 60_000 }).then(() => true, () => false);
  const found = await run(() => {
    const { guards } = window.__khanjar.mission;
    return { state: guards[1].state, near: guards[1].position.distanceTo(guards[2].position), hunted: guards.some((g) => g.state === 'alert') };
  });
  check('a guard finds the body, raises the alarm and searches round it', reported && found.state === 'search' && found.near < 4 && !found.hunted, found);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  await browser.close();
  await server.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed — screenshots in e2e/shots/`);
  process.exit(failed ? 1 : 0);
}
