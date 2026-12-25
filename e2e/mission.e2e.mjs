// Mission 1 in the fort, end to end: garrison, the mark in the palace, restricted ground, porters and blending,
// the four ways in (gate crowd, wall, postern with the havildar's key, culvert), the three opportunities, the
// ledger, the kill and the roused fort, escape to the safehouse, and death. Run: node e2e/mission.e2e.mjs
import { createServer } from 'vite';
import { bootGame } from './harness.mjs';
import { onTheFrame } from './onTheFrame.mjs';
import { gather } from './tools/evidence.mjs';

const game = await bootGame();
const { check, page, run } = game;
const { seenWithin } = onTheFrame(run);
let failed = 1;
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { FORT_PLAN } = await vite.ssrLoadModule('/src/world/fortPlan.ts');
const { CULVERT, POSTERN, FORT_BOUNDS } = await vite.ssrLoadModule('/src/world/fortLayout.ts');
const { SAFEHOUSE } = await vite.ssrLoadModule('/src/world/layout.ts');
const NORTH = 0;
const SOUTH = Math.PI;
const WEST = -Math.PI / 2;

const at = (x, y, z, yaw = NORTH) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
const m = (fn, arg) => run(fn, arg);
const done = () => run(() => window.__khanjar.mission.done);
const action = () => run(() => {
  const el = document.querySelector('.kh-action');
  return el && !el.classList.contains('kh-hidden') ? el.textContent : null;
});
const hasCollider = (tag) => run((tag) => window.__khanjar.collision.colliders.some((c) => c.tag === tag), tag);

/** Restart, then make every guard blind (they ignore the player) unless `blind` is false. */
async function fresh({ blind = true } = {}) {
  await game.holdRestart();
  await game.waitState('stalk', 5000);
  await game.givePass(); // only with the clerk's pass is Mukund to be had
  await game.waitGame(0.3);
  await run(({ blind }) => {
    const { mission, player } = window.__khanjar;
    for (const g of mission.guards) { if (g.__update) g.update = g.__update; delete g.act; }
    window.__khanjar.timeScale = 1;
    if (blind) {
      for (const g of mission.guards) {
        g.__update ??= g.update.bind(g);
        g.update = (dt, s) => g.__update(dt, { ...s, watching: false });
      }
    }
    window.__realKill ??= player.kill.bind(player);
    player.kill = () => undefined;
  }, { blind });
}
/** Holds a guard still where it is. */
const still = (i) => run((i) => { window.__khanjar.mission.guards[i].act = () => undefined; }, i);
/** Puts him 1 m from Mukund and taps E 0.2 s later to the frame: Mukund strolls on, and a slow machine would let him out of reach. */
const strikeMukund = () => run(() => new Promise((resolve) => {
  const { mission: { target: { position: at } }, player } = window.__khanjar;
  player.teleport(at.x - 1, at.y, at.z, Math.PI / 2);
  const due = window.__gameTime + 0.2;
  window.__onFrame = () => {
    if (window.__gameTime < due) return;
    window.__onFrame = null;
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
    resolve();
  };
}));
const havildarIndex = () => run(() => window.__khanjar.mission.guards.findIndex((g) => g.hasKey));

try {
  await game.begin();
  await fresh();

  // --- The garrison and the mark ------------------------------------------------------------------------------------
  const roster = await run(() => {
    const { mission } = window.__khanjar;
    return {
      total: mission.guards.length, archers: mission.guards.filter((g) => g.archetype === 'archer').length,
      brutes: mission.guards.filter((g) => g.archetype === 'brute').length, keys: mission.guards.filter((g) => g.hasKey).length,
      target: { x: mission.target.position.x, z: mission.target.position.z },
      text: document.querySelector('.kh-objective p')?.textContent ?? '',
    };
  });
  check('the garrison is 14-22 strong: archers, brutes, one havildar with the key', roster.total >= 14 && roster.total <= 22 && roster.archers >= 5 && roster.brutes >= 2 && roster.keys === 1, roster);
  check('Rai Mukund starts in the palace, and the contract says he is inside the qila', roster.target.x < -125 && /qila/.test(roster.text), roster);

  // --- Restricted ground ------------------------------------------------------------------------------------------------
  await at(-60, 0, 0, WEST);
  await game.waitGame(0.4);
  const outside = await run(() => ({ r: window.__khanjar.mission.restricted, shown: !document.querySelector('.kh-restricted').classList.contains('kh-hidden') }));
  await at(-95, 0, -3, WEST);
  await game.waitGame(0.4);
  const inside = await run(() => ({ r: window.__khanjar.mission.restricted, shown: !document.querySelector('.kh-restricted').classList.contains('kh-hidden') }));
  check('the Restricted tag shows inside the fort walls only', !outside.r && !outside.shown && inside.r && inside.shown, { outside, inside });
  await game.shot('m01-restricted-tag.png');

  // Suspicion fills twice as fast inside: a sentry watching the player 8 m off, in each place. Each meter is read
  // after the same half second of game time, stepped in the page from a fresh guard, so load cannot move it.
  const meter = async (px, pz, gx, gz) => {
    await fresh({ blind: false });
    await run(() => window.__khanjar.mission.guards.forEach((g, i) => { if (i !== 0) { g.__u ??= g.update; g.update = () => undefined; g.position.set(300 + i, 0, 300); } }));
    await at(px, 0, pz, NORTH);
    return run(([gx, gz, px, pz]) => {
      const { mission, player } = window.__khanjar;
      const g = mission.guards[0];
      g.reset();
      g.position.set(gx, 0, gz); g.faceToward({ x: px, z: pz }, 100); g.act = () => undefined;
      for (let step = 0; step < 30; step++) { player.update(1 / 60); mission.update(1 / 60); }
      return g.detection;
    }, [gx, gz, px, pz]);
  };
  const open = await meter(-50, -40, -50, -32);
  const fort = await meter(-100, -3, -100, 5);
  const ratio = fort / open;
  check('detection fills twice as fast inside the restricted area', open > 0.05 && open < 0.2 && ratio > 1.9 && ratio < 2.1, { open, fort, ratio });

  // --- Porters and blending ---------------------------------------------------------------------------------------------------
  await fresh();
  await run(() => { window.__khanjar.timeScale = 4; });
  // Watched on every frame in the page: looks from here are too far apart to catch where they turn round.
  const { minX, maxX, seenIn } = await run(() => new Promise((done) => {
    const seen = { minX: Infinity, maxX: -Infinity, seenIn: null };
    const end = window.__gameTime + 40;
    window.__onFrame = () => {
      for (const { x, z } of window.__khanjar.mission.porters) {
        seen.minX = Math.min(seen.minX, x);
        seen.maxX = Math.max(seen.maxX, x);
        if (x < -84) seen.seenIn ??= [x, z];
      }
      if (window.__gameTime < end && !(seen.seenIn && seen.maxX > -70)) return;
      window.__onFrame = undefined;
      done(seen);
    };
  }));
  await run(() => { window.__khanjar.timeScale = 1; });
  check('porters walk in and out through the gate', minX < -84 && maxX > -70, { minX, maxX });
  // Walk with them: stand among a group inside the fort.
  await run(() => { window.__khanjar.timeScale = 4; });
  // Put among them on the frame the first is well inside: they walk on while a look from here travels.
  const joined = await seenWithin(40, (yaw) => {
    const near = window.__khanjar.mission.porters.find((p) => p.x < -86);
    if (!near) return false;
    window.__khanjar.timeScale = 1;
    window.__khanjar.player.teleport(near.x, 0, near.z + 0.4, yaw);
    return true;
  }, WEST);
  const among = joined === null ? null : await seenWithin(0.6, () => window.__khanjar.mission.blended && window.__khanjar.mission.restricted);
  await game.shot('m02-porters-blend.png');
  await at(-112, 0, 3, NORTH);
  await game.waitGame(0.4);
  const alone = await run(() => window.__khanjar.mission.blended);
  check('among the porters inside the fort the player blends; alone in the courtyard he does not', among !== null && !alone, { joined, among, alone });

  // --- Ways in: the wall --------------------------------------------------------------------------------------------------------
  await fresh();
  await at(-72.8, 0, 16, WEST);
  await game.waitGame(0.3);
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('Space'); await page.keyboard.down('KeyW');
  const topped = await game.until((s) => s.onRoof && s.y > 13.5, 16);
  for (const k of ['KeyW', 'Space', 'ShiftLeft']) await page.keyboard.up(k);
  check('way in: the curtain wall climbs to the wall walk (and is restricted ground)', topped.onRoof && (await run(() => window.__khanjar.mission.restricted)), topped);

  // --- Ways in: the culvert ----------------------------------------------------------------------------------------------------------
  await fresh();
  const [cx, cz] = FORT_PLAN.culvert.from;
  await at(cx, 0, cz, NORTH);
  await game.waitGame(0.3);
  const through = await game.holdUntil(['KeyW'], (s) => s.z > FORT_PLAN.culvert.to[1] - 0.2, 6);
  check('way in: the culvert is open and leads into the stable yard', through.z > FORT_PLAN.culvert.to[1] - 0.2, through);

  // --- The postern, the havildar's key (O1) -----------------------------------------------------------------------------------
  await fresh();
  await at(POSTERN.x, 0, FORT_BOUNDS.north + 2, SOUTH);
  await game.waitGame(0.3);
  const sealed = await game.holdUntil(['KeyW'], (s) => s.z < FORT_BOUNDS.north - 1.5, 2);
  check('the postern is locked without the key', sealed.z > FORT_BOUNDS.north - 0.5 && (await hasCollider('fort-postern')), sealed);
  const hi = await havildarIndex();
  await still(hi);
  await run((hi) => {
    const g = window.__khanjar.mission.guards[hi];
    const back = g.facing + Math.PI;
    window.__khanjar.player.teleport(g.position.x + Math.sin(back) * 1.2, g.position.y, g.position.z + Math.cos(back) * 1.2, g.facing);
  }, hi);
  await game.waitGame(0.3);
  const prompt = await action();
  await game.shot('m03-key-prompt.png');
  const markerShown = await run(() => document.querySelectorAll('.kh-opportunity:not(.kh-hidden)').length);
  await page.keyboard.press('KeyE');
  await game.waitGame(0.3);
  const toast = await run(() => ({ text: document.querySelector('.kh-toast')?.textContent, shown: !document.querySelector('.kh-toast')?.classList.contains('kh-hidden'), notes: [...document.querySelectorAll('.kh-notes li')].map((l) => l.textContent) }));
  await game.shot('m03b-key-toast.png');
  check('lifting the key gives a toast and a note under the contract', toast.shown && /Key lifted/.test(toast.text) && toast.notes.length === 1, toast);
  const keyDone = await run((hi) => ({ has: window.__khanjar.mission.guards[hi].hasKey, alive: window.__khanjar.mission.guards[hi].alive }), hi);
  check('O1: from behind, unseen, E lifts the havildar’s key (he lives, a world marker shows)', /Lift the key/.test(prompt ?? '') && !keyDone.has && keyDone.alive && markerShown >= 1 && (await done()).length === 1, { prompt, keyDone, markerShown });
  await at(POSTERN.x, 0, FORT_BOUNDS.north + 2, SOUTH);
  await game.waitGame(0.3);
  const unlockPrompt = await action();
  await game.shot('m04-postern-prompt.png');
  await page.keyboard.press('KeyE');
  await game.waitGame(0.8);
  const opened = await game.holdUntil(['KeyW'], (s) => s.z < FORT_BOUNDS.north - 3.5, 4);
  await game.shot('m05-postern-open.png');
  check('way in: with the key the postern unlocks, swings open and can be walked through', /Unlock the postern/.test(unlockPrompt ?? '') && !(await hasCollider('fort-postern')) && opened.z < FORT_BOUNDS.north - 3.5, { unlockPrompt, opened });

  // Key from a body.
  await fresh();
  const hj = await havildarIndex();
  await run((hj) => {
    const g = window.__khanjar.mission.guards[hj];
    g.kill();
    window.__khanjar.player.teleport(g.position.x + 0.8, g.position.y, g.position.z, 0);
  }, hj);
  await game.waitGame(0.3);
  const bodyPrompt = await action();
  await page.keyboard.press('KeyE');
  await game.waitGame(0.2);
  check('O1: the key can be taken from his body', /Take the key/.test(bodyPrompt ?? '') && (await done()).length === 1, bodyPrompt);

  // --- The cells (O2) ----------------------------------------------------------------------------------------------------------------
  await fresh();
  const [dx, dz] = FORT_PLAN.cells.door;
  const sentry = await run(() => window.__khanjar.mission.guards.findIndex((g) => g.archetype === 'regular' && g.position.x > -72 && g.position.y < 1 && g.position.x < -60));
  await at(dx, 0, dz + 2, SOUTH);
  await game.waitGame(0.3);
  const cellPrompt = await action();
  const startPos = await run(() => window.__khanjar.mission.prisoners.positions.map((p) => [p.x, p.z]));
  await page.keyboard.press('KeyE');
  await game.waitGame(0.4);
  await at(-120, 0, 3, NORTH); // out of the way while they run
  await game.waitGame(5);
  const run1 = await run(() => ({ released: window.__khanjar.mission.prisoners.released, pos: window.__khanjar.mission.prisoners.positions.map((p) => [p.x, p.z]) }));
  const moved = run1.pos.map((p, i) => Math.hypot(p[0] - startPos[i][0], p[1] - startPos[i][1]));
  await game.shot('m06-prisoners-run.png');
  const lured = await run((s) => {
    const g = window.__khanjar.mission.guards[s];
    return g ? Math.hypot(g.position.x - (-76 + 3), g.position.z) : null;
  }, sentry);
  check('O2: unlocking the cells frees the prisoners, who run for the gate', /Unlock the cells/.test(cellPrompt ?? '') && run1.released && moved.every((d) => d > 3) && !(await hasCollider('fort-cell-door')), { cellPrompt, moved });
  await game.waitGame(8);
  const luredAfter = await run((s) => {
    const g = window.__khanjar.mission.guards[s];
    return Math.hypot(g.position.x - (-76 + 3), g.position.z - 0);
  }, sentry);
  check('O2: the breakout draws the outer-ward guards to the gate', sentry >= 0 && luredAfter < 5, { sentry, luredAfter, lured });

  // --- The daftar's back door (O3) ------------------------------------------------------------------------------------------------------
  await fresh();
  const room = FORT_PLAN.daftar.room;
  const [bx, bz] = FORT_PLAN.daftar.backDoor;
  const cxr = (room[0] + room[3]) / 2;
  const czr = (room[2] + room[5]) / 2;
  const len = Math.hypot(cxr - bx, czr - bz);
  const stand = [bx + ((cxr - bx) / len) * 1.4, bz + ((czr - bz) / len) * 1.4];
  await at(stand[0], room[1], stand[1], Math.atan2(bx - stand[0], bz - stand[1]));
  await game.waitGame(0.3);
  const backPrompt = await action();
  await game.shot('m07-backdoor-prompt.png');
  await page.keyboard.press('KeyE');
  await game.waitGame(0.8);
  const out = await game.holdUntil(['KeyW'], (s) => s.x < room[0] - 0.8 || s.x > room[3] + 0.8 || s.z < room[2] - 0.8 || s.z > room[5] + 0.8, 4);
  check('O3: from inside the record room E unbars the back door, a quiet way out', /Unbar the back door/.test(backPrompt ?? '') && !(await hasCollider('fort-daftar-back')) && (await done()).length === 1, { backPrompt, out });

  // --- The ledger ----------------------------------------------------------------------------------------------------------------------------
  await fresh();
  const [lx, ly, lz] = FORT_PLAN.daftar.chest;
  await at(lx + 1.2, room[1], lz, WEST);
  await game.waitGame(0.3);
  const ledgerPrompt = await action();
  await page.keyboard.press('KeyE');
  await game.waitGame(0.3);
  check('E at the daftar chest takes the ledger', /ledger/i.test(ledgerPrompt ?? '') && (await run(() => window.__khanjar.mission.ledger)), ledgerPrompt);

  // --- Under the marble, and the clerk's word (game/evidence.ts) -----------------------------------------------------------------------------
  await fresh();
  const { sacks, clerkWrites } = await gather(game);
  check('E in the magazine shows what is under the marble', /sacks/.test(sacks.prompt ?? '') && sacks.done, sacks);
  check('the clerk writes once his master is dead, not before', clerkWrites.before === null && /clerk/.test(clerkWrites.after ?? '') && clerkWrites.done, clerkWrites);

  // --- Mukund runs from a fight: to the inner gate or back to his desk --------------------------------------------------------------------
  await fresh();
  await run(() => {
    const { mission } = window.__khanjar;
    const t = mission.target;
    const g = mission.guards[0];
    g.position.set(t.position.x + 3, t.position.y, t.position.z);
    g.alert({ x: t.position.x, z: t.position.z });
  });
  await game.waitGame(0.8);
  const fled = await run(() => ({ fleeing: window.__khanjar.mission.target.fleeing, goal: window.__khanjar.mission.target.flight.goal }));
  const refuge = FORT_PLAN.targetRefuge.some(([x, z]) => x === fled.goal?.x && z === fled.goal?.z);
  check('seeing a fight, Mukund runs for one of his refuges', fled.fleeing && refuge, fled);

  // --- The kill, the roused fort, escape, complete ----------------------------------------------------------------------------------------------
  await fresh();
  await strikeMukund();
  await game.waitState('escape', 4000);
  // Word has to travel: the men nearest the palace first, the far side of the bazaar last.
  await run(() => { window.__khanjar.timeScale = 4; });
  await page.waitForFunction(() => {
    const woken = (window.__woken ??= new Set());
    const live = window.__khanjar.mission.guards.filter((g) => g.alive);
    for (const g of live) if (g.state === 'alert' || g.state === 'search') woken.add(g);
    return live.every((g) => woken.has(g));
  }, null, { timeout: 30_000, polling: 'raf' }).catch(() => undefined);
  await run(() => { window.__khanjar.timeScale = 1; });
  const roused = await run(() => {
    const live = window.__khanjar.mission.guards.filter((g) => g.alive);
    return { live: live.length, hunting: live.filter((g) => window.__woken.has(g)).length, state: window.__khanjar.mission.state, objective: document.querySelector('.kh-objective p').textContent };
  });
  await game.shot('m08-roused.png');
  check('the kill rouses the whole fort and sets the escape', roused.state === 'escape' && roused.hunting === roused.live && /He is dead\. Get out\./.test(roused.objective), roused);
  await at(SAFEHOUSE.x, SAFEHOUSE.y + 0.2, SAFEHOUSE.z, NORTH);
  await game.waitGame(0.5);
  const complete = await game.waitState('complete', 4000);
  const endText = await run(() => document.querySelector('.kh-screen[data-ending] .kh-end-title')?.textContent);
  check('reaching the safehouse roof completes the contract', complete && endText === 'The First Name', endText);

  // The complete screen lists the optional objectives done.
  await fresh();
  const hk = await havildarIndex();
  await run((hk) => { const g = window.__khanjar.mission.guards[hk]; g.kill(); window.__khanjar.player.teleport(g.position.x + 0.8, g.position.y, g.position.z, 0); }, hk);
  await game.waitGame(0.4);
  await page.keyboard.press('KeyE');
  await game.waitGame(0.4);
  await strikeMukund();
  await game.waitState('escape');
  await at(SAFEHOUSE.x, SAFEHOUSE.y + 0.2, SAFEHOUSE.z, NORTH);
  await game.waitState('complete');
  await page.waitForSelector('.kh-end-extras li', { timeout: 5000 }).catch(() => {});
  const extras = await run(() => [...document.querySelectorAll('.kh-end-extras li')].map((l) => l.textContent));
  await game.shot('m09-complete.png');
  check('the complete screen lists the optional objectives done', extras.length === 1 && /key/.test(extras[0]), extras);

  // --- HUD honesty: rings sit on guards, the strike prompt needs a real target, end pages are clean ----------------------------
  await game.waitGame(0.3);
  const ringsOnComplete = await run(() => document.querySelectorAll('.kh-guard:not(.kh-hidden)').length);
  check('no alert rings float behind the complete screen', ringsOnComplete === 0, { ringsOnComplete });
  await fresh({ blind: false });
  await at(-95, 0, -3, WEST);
  await run(() => {
    const { mission } = window.__khanjar;
    // Three guards 15 m ahead in the open courtyard (west), hunting but not yet in melee.
    [[-110, -3], [-111, 2], [-109, -7]].forEach(([x, z], i) => { mission.guards[i].position.set(x, 0, z); });
    mission.guards.forEach((g) => g.alert({ x: -95, z: -3 }));
  });
  await game.waitGame(0.6);
  // Looked at on each of twelve frames while he looks round: a ring placed by the last frame's view would trail.
  const rings = await run(async () => {
    const { camera, mission, player } = window.__khanjar;
    const V = camera.position.constructor;
    const seen = { shown: 0, orphans: 0 };
    for (let frame = 0; frame < 12; frame++) {
      player.camera.yaw += frame < 6 ? 0.06 : -0.06;
      await new Promise(requestAnimationFrame);
      const heads = mission.guards.filter((g) => g.alive).map((g) => new V(g.position.x, g.position.y + 2.3, g.position.z).project(camera))
        .filter((p) => p.z < 1).map((p) => ({ x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight }));
      const shown = [...document.querySelectorAll('.kh-guard:not(.kh-hidden)')]
        .map((el) => /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform)).filter(Boolean);
      seen.shown += shown.length;
      seen.orphans += shown.filter(([, x, y]) => !heads.some((h) => Math.hypot(h.x - x, h.y - y) < 30)).length;
    }
    return seen;
  });
  check('every visible alert ring is on a guard’s head', rings.shown > 0 && rings.orphans === 0, rings);

  await fresh();
  // Beside a porter, facing the way where nobody stands: the group keeps clear of him, so which way that is varies.
  const crowdCase = await run(() => {
    const { mission, player } = window.__khanjar;
    const [porter] = mission.porters;
    const spots = Array.from({ length: 24 }, (_, i) => {
      const yaw = (i / 24) * Math.PI * 2;
      const at = { x: porter.x + Math.sin(yaw) * 0.8, z: porter.z + Math.cos(yaw) * 0.8 };
      const ahead = mission.porters.map((p) => {
        const off = Math.atan2(p.x - at.x, p.z - at.z) - yaw;
        return Math.cos(off) > 0 ? Math.hypot(p.x - at.x, p.z - at.z) : Infinity;
      });
      return { yaw, ...at, clear: Math.min(...ahead) };
    });
    const best = spots.reduce((a, c) => (c.clear > a.clear ? c : a));
    player.teleport(best.x, 0, best.z, best.yaw);
    return best;
  });
  await game.waitGame(0.2);
  const around = await run(() => {
    const { mission, player } = window.__khanjar;
    const { x, z } = player.position;
    const inFront = mission.porters.filter((p) => Math.hypot(p.x - x, p.z - z) < 2
      && Math.cos(Math.atan2(p.x - x, p.z - z) - player.yaw) > 0.5).length;
    const close = mission.porters.filter((p) => Math.hypot(p.x - x, p.z - z) < 2).length;
    return { inFront, close, prompts: document.querySelectorAll('.kh-prompt:not(.kh-hidden):not(.kh-action)').length };
  });
  check('standing in a crowd with nobody in front shows no strike prompt',
    around.close > 0 && around.inFront === 0 && around.prompts === 0, { ...around, crowdCase });

  // --- Death fails the contract -----------------------------------------------------------------------------------------------------------------------
  await game.restart();
  await run(() => { window.__khanjar.player.kill = window.__realKill; window.__khanjar.player.kill(); });
  const failedState = await game.waitState('failed', 4000);
  check('death is the fail state', failedState, await run(() => ({ state: window.__khanjar.mission.state, mode: window.__khanjar.player.mode })));

  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  failed = 0;
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  await vite.close();
  failed = (await game.finish()) || failed;
  process.exit(failed ? 1 : 0);
}
