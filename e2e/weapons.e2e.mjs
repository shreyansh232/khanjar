// End-to-end ranged weapons: archers (draw, loose, hit, dodge, stick, fade, cap), throwing knives (kill,
// soft-lock, pickup, caches, HUD count) and the mini-map. Staged on the open street south of the bazaar:
// the player at (0, -36) facing north (+Z). Run: node e2e/weapons.e2e.mjs
import { bootGame } from './harness.mjs';

const game = await bootGame();
const { check, page, run } = game;
let failed = 1;

/** Restarts the mission, un-parks guards, and logs ranged events into window.__ev. */
async function fresh() {
  await game.holdRestart();
  await game.waitState('stalk', 5000);
  await game.waitGame(0.2);
  await run(async () => {
    const { events } = await import('/src/core/events.ts');
    for (const g of window.__khanjar.mission.guards) { if (g.__update) g.update = g.__update; delete g.act; }
    window.__khanjar.cameraOverride = undefined;
    window.__khanjar.timeScale = 1;
    window.__ev ??= [];
    window.__ev.length = 0;
    if (window.__logging) return;
    window.__logging = true;
    const names = ['arrowDraw', 'arrowLoose', 'arrowHit', 'throw', 'knifeHit', 'knifePickup', 'playerHurt', 'kill', 'dodge', 'shout', 'alert'];
    for (const name of names) events.on(name, (p) => window.__ev.push({ name, ...p, t: window.__gameTime }));
  });
}

const events = (name) => run((name) => window.__ev.filter((e) => e.name === name), name);
const state = () => run(() => {
  const c = window.__khanjar.mission.combat;
  return { hp: c.health, knives: c.ranged.knives, arrows: c.ranged.arrowsInFlight, stuck: c.ranged.arrowsStuck,
    thrown: c.ranged.knivesInFlight, lying: c.ranged.knivesLying, caches: c.ranged.caches, underFire: c.ranged.underFire };
});
const archerIds = () => run(() => window.__khanjar.mission.guards.flatMap((g, i) => (g.archetype === 'archer' ? [i] : [])));

/** Every guard except `keep` is moved away, blind and standing still (until `fresh`). */
const park = (keep) => run((keep) => {
  window.__khanjar.mission.guards.forEach((g, i) => {
    if (keep.includes(i)) return;
    g.__update ??= g.update;
    g.update = (dt, sighting) => g.__update(dt, { ...sighting, watching: false });
    g.act = () => undefined; // stands where it is
    g.position.set(300 + i * 3, 0, 300);
  });
}, keep);

/** Puts guard `i` at (x, z) facing (fx, fz). */
const place = (i, x, z, face = [0, -36], { y = 0 } = {}) => run(([i, x, y, z, face]) => {
  const g = window.__khanjar.mission.guards[i];
  g.position.set(x, y, z);
  g.faceToward({ x: face[0], z: face[1] }, 100);
}, [i, x, y, z, face]);

/** Alerts an archer so it hunts the player; its shots have no scatter. */
const hunt = (i) => run((i) => {
  const g = window.__khanjar.mission.guards[i];
  g.archery.rand = () => 0;
  g.alert({ x: window.__khanjar.player.position.x, z: window.__khanjar.player.position.z });
}, i);

const untilGame = async (pred, seconds) => {
  const end = (await game.gameTime()) + seconds;
  while ((await game.gameTime()) < end) {
    if (await pred()) return true;
    await page.waitForTimeout(30);
  }
  return pred();
};

/**
 * Holds `held` and taps `tapped` in the page `delay` s of game time after the next arrow is loosed, for `seconds`.
 * Returns the game times of that loose, of the press and of the arrow's hit, to tell why a dodge failed.
 */
const reactToLoose = (held, tapped, delay, seconds) => run(async ([held, tapped, delay, seconds]) => {
  const { events } = await import('/src/core/events.ts');
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  let loosed = Infinity;
  const at = {};
  const off = [
    events.on('arrowLoose', () => { loosed = Math.min(loosed, window.__gameTime); }),
    events.on('arrowHit', () => { at.hit ??= window.__gameTime; }),
  ];
  const giveUp = window.__gameTime + 4;
  await new Promise((resolve) => {
    let pressed = false;
    window.__onFrame = () => {
      const since = window.__gameTime - loosed;
      if (!pressed && since >= delay) { key('keydown', held); key('keydown', tapped); pressed = true; at.press = window.__gameTime; }
      if (since < delay + seconds && window.__gameTime < giveUp) return;
      window.__onFrame = null;
      key('keyup', tapped); key('keyup', held);
      resolve();
    };
  });
  off.forEach((stop) => stop());
  return { loose: loosed, ...at };
}, [held, tapped, delay, seconds]);

/** Camera that watches `pick()` (a point) from `offset`. */
const watch = (src, offset) => run(([src, offset]) => {
  const fn = new Function('mission', `return (${src})`);
  window.__khanjar.cameraOverride = (cam) => {
    const p = fn(window.__khanjar.mission);
    if (!p) return;
    cam.position.set(p.x + offset[0], p.y + offset[1], p.z + offset[2]);
    cam.lookAt(p.x, p.y, p.z);
  };
}, [src, offset]);

/** Pixel probe of the mini-map canvas: counts pixels near a colour within a radius of the centre. */
const mapPixels = (colour, tolerance = 40) => run(([colour, tolerance]) => {
  const canvas = document.querySelector('.kh-minimap canvas');
  const g = canvas.getContext('2d');
  const { data, width, height } = g.getImageData(0, 0, canvas.width, canvas.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    if (Math.abs(data[i] - colour[0]) + Math.abs(data[i + 1] - colour[1]) + Math.abs(data[i + 2] - colour[2]) < tolerance) n++;
  }
  return { n, width, height };
}, [colour, tolerance]);
const mapSnapshot = () => run(() => {
  const canvas = document.querySelector('.kh-minimap canvas');
  return Array.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data);
});

try {
  await game.begin();
  await fresh();
  const [a0, a1, a2, a3] = await archerIds();
  // Fort archers: the two rampart patrols come first, then the posts.
  check('the garrison has archers: two rampart patrols plus posts', (await archerIds()).length >= 5, await archerIds());

  // --- Archer: draws with a telegraph, looses, hits a player who stands still --------------------------------
  await game.teleport(0, 0, -36);
  await park([a0]);
  await place(a0, 0, -8, [0, -36]);
  await watch('mission.guards[' + a0 + '].position', [3.4, 1.0, -2.2]);
  await hunt(a0);
  await game.waitGame(0.55);
  const drawing = await run((i) => ({ phase: window.__khanjar.mission.guards[i].archery.phase, under: window.__khanjar.mission.combat.ranged.underFire }), a0);
  await game.shot('w01-archer-draws.png');
  const hit = await untilGame(async () => (await events('playerHurt')).length > 0, 4);
  const [start] = await events('arrowDraw');
  const [loose] = await events('arrowLoose');
  const [hurt] = await events('playerHurt');
  check('an archer draws his bow (draw phase, under-fire flag)', drawing.phase === 'draw' && drawing.under, drawing);
  check('the draw is a ~1 s telegraph: draw event, then loose', start && loose && loose.t - start.t > 0.85 && loose.t - start.t < 1.4, { start: start?.t, loose: loose?.t });
  check('the arrow is a real projectile that hits the player for damage', hit && hurt?.damage === 16 && hurt.health === 84, hurt);
  check('the arrow travels (flight takes time)', hurt && loose && hurt.t - loose.t > 0.4, { flight: hurt?.t - loose?.t });
  const gearShown = await run((i) => window.__khanjar.mission.guards[i].archery.gear.bow.group.visible, a0);
  check('the archer carries a visible bow', gearShown);

  // --- A post archer on the gate tower shoots down at the road from his height -------------------------------
  await fresh();
  const post = await run((i) => { const g = window.__khanjar.mission.guards[i]; return { x: g.position.x, y: g.position.y, z: g.position.z }; }, a2);
  await park([a2]);
  await game.teleport(post.x + 18, 0, post.z + 4);
  await watch(`(({ position: p }) => ({ x: p.x, y: p.y + 1.4, z: p.z }))(mission.guards[${a2}])`, [9, -1.5, 5]);
  await hunt(a2);
  // The archer is above the frame: an edge pointer must flag him while he draws.
  const flagged = await untilGame(async () => run(() => document.querySelectorAll('.kh-shooter:not(.kh-hidden)').length > 0), 3);
  await game.shot('w08-archer-telegraph.png');
  check('a drawing archer above the frame is flagged by an on-screen pointer', flagged);
  await untilGame(async () => (await events('playerHurt')).length > 0 || (await events('arrowHit')).length > 0, 5);
  await game.shot('w07-tower-archer.png');
  const tower = await run((i) => window.__khanjar.mission.guards[i].position.y, a2);
  check('a post archer stays at his height (a tower top) and shoots the player below', post.y >= 8 && Math.abs(tower - post.y) < 0.05 && (await events('arrowLoose')).length >= 1, { postY: post.y, nowY: tower });

  // --- Dodging: running sideways makes the aimed shot miss; the arrow sticks in the ground -------------------
  // Staged outside the gate: the sprint needs a clear lane, or he pulls up against a wall into the led shot.
  await fresh();
  await game.teleport(-70, 0, -12);
  await park([a0]);
  await place(a0, -70, 14, [-70, -12]);
  await hunt(a0);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyA');
  const loosed = await untilGame(async () => (await events('arrowLoose')).length > 0, 3);
  await watch('{x: window.__khanjar.player.position.x, y: 1.2, z: window.__khanjar.player.position.z}', [3, 1, 1]);
  await game.waitGame(1.4);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('ShiftLeft');
  const missed = await state();
  const landed = (await events('arrowHit')).filter((e) => e.target === 'ground' || e.target === 'wall');
  check('sprinting sideways dodges the arrow (no damage)', loosed && missed.hp === 100 && (await events('playerHurt')).length === 0, missed);
  check('a missed arrow sticks in the world', landed.length >= 1 && missed.stuck >= 1, { landed: landed.length, stuck: missed.stuck });

  // --- Dodging: a roll after the loose slips under it --------------------------------------------------------
  await fresh();
  await game.teleport(0, 0, -36);
  await park([a0]);
  await place(a0, 0, -8, [0, -36]);
  await hunt(a0);
  const rollTimes = await reactToLoose('KeyA', 'KeyV', 0.12, 0.7);
  const rolled = await state();
  const sidestep = await game.player();
  const rolls = (await events('dodge')).length;
  check('a roll under fire dodges the arrow', rolls >= 1 && rolled.hp === 100 && Math.abs(sidestep.x) > 1.5,
    { rolls, ...rollTimes, x: sidestep.x, z: sidestep.z, rolled });
  await game.waitGame(0.6);

  // --- Space rolls too while an archer draws (the jump stands aside) ----------------------------------------------------
  await fresh();
  await game.teleport(0, 0, -36);
  await park([a0]);
  await place(a0, 0, -8, [0, -36]);
  await hunt(a0);
  await reactToLoose('KeyA', 'Space', 0.12, 0.7);
  const spaceRoll = await game.player();
  check('Space rolls (does not jump) while an arrow is in flight', (await events('dodge')).length >= 1 && Math.abs(spaceRoll.x) > 1.5 && (await state()).hp === 100, spaceRoll);
  await game.waitGame(0.6);

  // --- Breaking line of sight: no draw behind a wall -----------------------------------------------------------
  await fresh();
  const wall = await run(async () => {
    const { BUILDINGS } = await import('/src/world/layout.ts');
    const b = BUILDINGS.find((b) => b.h > 4 && b.w > 5 && b.d > 5 && Math.abs(b.z) < 6) ?? BUILDINGS[0];
    return { x: b.x, z: b.z, w: b.w, d: b.d, h: b.h };
  });
  const ax = wall.x - wall.w / 2 - 5;
  const px = wall.x + wall.w / 2 + 5;
  await game.teleport(px, 0, wall.z);
  await park([a0]);
  await place(a0, ax, 0, [px, wall.z]);
  await hunt(a0);
  await game.waitGame(3.5);
  const hidden = await run(([ax, px, z]) => {
    const { collision, player } = window.__khanjar;
    const g = window.__khanjar.mission.guards[0];
    return { drew: window.__ev.some((e) => e.name === 'arrowDraw'), blocked: !collision.lineOfSight({ x: ax, y: 1.6, z }, { x: px, y: 1.2, z }) };
  }, [ax, px, wall.z]);
  check('a wall between archer and player stops the shooting', hidden.blocked && !hidden.drew, hidden);

  // --- Arrows fade after a while ----------------------------------------------------------------------------
  await fresh();
  await game.teleport(-70, 0, -12);
  await park([a0]);
  await place(a0, -70, 14, [-70, -12]);
  await hunt(a0);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyA');
  await untilGame(async () => (await events('arrowHit')).length > 0, 4);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('ShiftLeft');
  await run(() => window.__khanjar.mission.guards.forEach((g) => g.archetype === 'archer' && (g.update = () => undefined)));
  const before = await state();
  await run(() => { window.__khanjar.timeScale = 8; });
  await untilGame(async () => (await state()).stuck === 0, 40);
  await run(() => { window.__khanjar.timeScale = 1; });
  check('stuck arrows fade away after a while', before.stuck >= 1 && (await state()).stuck === 0, { before: before.stuck, after: (await state()).stuck });

  // --- At most two archers draw at once ----------------------------------------------------------------------
  await fresh();
  await game.teleport(0, 0, -36);
  const four = [a0, a1, a2, a3];
  await park(four);
  for (const [k, id] of four.entries()) { await place(id, -6 + k * 4, -14, [0, -36]); await hunt(id); }
  let peak = 0;
  const end = (await game.gameTime()) + 5;
  while ((await game.gameTime()) < end) {
    peak = Math.max(peak, await run(() => window.__khanjar.mission.guards.filter((g) => g.drawing).length));
    await page.waitForTimeout(25);
  }
  check('four archers: never more than two draw at once, and two do', peak === 2, { peak });
  await run(() => window.__khanjar.mission.guards.forEach((g) => g.archetype === 'archer' && (g.update = () => undefined)));

  // --- Throwing knife: kills an unaware guard at range ---------------------------------------------------------
  await fresh();
  await game.teleport(0, 0, -36);
  await park([]);
  await place(0, 0, -20, [0, 0]);
  const before0 = await state();
  await watch('{x: window.__khanjar.player.position.x, y: 1.6, z: window.__khanjar.player.position.z}', [2.6, 1.0, -3]);
  await page.keyboard.press('KeyT');
  await game.waitGame(0.3);
  await game.shot('w02-knife-in-flight.png');
  await untilGame(async () => (await events('knifeHit')).length > 0, 2);
  const kill = (await events('kill'))[0];
  const after0 = await state();
  const hitFlag = (await events('knifeHit'))[0];
  check('T throws a knife (count 3 -> 2) that flies', before0.knives === 3 && after0.knives === 2 && (await events('throw')).length === 1);
  check('the knife kills an unaware guard at 16 m, as a stealth kill', kill?.stealth === true && kill.victim === 'guard' && hitFlag?.lethal, { kill, hitFlag });
  check('the thrown knife lies by the body, ready to be picked up', after0.lying === 1, after0);
  const hud = await run(() => {
    const k = document.querySelector('.kh-knives');
    return { count: k.dataset.count, spent: k.querySelectorAll('.kh-spent').length, pips: k.querySelectorAll('.kh-pip').length };
  });
  check('the HUD shows the knife count (2 of 5 filled)', hud.count === '2' && hud.spent === 3 && hud.pips === 5, hud);
  await game.shot('w03-knife-hud.png');

  // --- Pick the knife back up by walking over it ------------------------------------------------------------------
  const lying = await run(() => {
    const p = window.__khanjar.mission.combat.rangedFire.pickups.list.find((k) => !k.cache);
    return { x: p.position.x, y: p.position.y, z: p.position.z };
  });
  await game.teleport(lying.x, 0, lying.z - 3);
  await game.holdUntil(['KeyW'], (s) => Math.abs(s.z - lying.z) < 0.9, 3);
  await game.waitGame(0.2);
  const picked = await state();
  check('walking over a lying knife picks it up (2 -> 3)', picked.knives === 3 && picked.lying === 0 && (await events('knifePickup')).length === 1, picked);

  // --- E picks up knives within reach ---------------------------------------------------------------------------
  await run(() => { window.__khanjar.mission.combat.rangedFire.kit.count = 1; });
  await game.teleport(0, 0, -36);
  await run(() => {
    const knife = new window.__khanjar.player.character.root.constructor();
    knife.position.set(1.7, 0, -36);
    window.__khanjar.mission.combat.rangedFire.pickups.addKnife(knife);
  });
  const beforeE = await state();
  await page.keyboard.press('KeyE');
  await game.waitGame(0.2);
  check('E picks up a knife lying within reach', beforeE.knives === 1 && (await state()).knives === 2, { before: beforeE.knives, after: (await state()).knives });

  // --- Soft-lock: the victim nearest the camera line is hit; one outside the cone is ignored ------------------------------
  await fresh();
  await game.teleport(0, 0, -36);
  await park([]);
  const bearing = (deg, d) => [-Math.sin((deg * Math.PI) / 180) * d, -36 + Math.cos((deg * Math.PI) / 180) * d];
  await place(0, ...bearing(18, 12), [0, -36]);   // inside the cone, farther off the line
  await place(1, ...bearing(-4, 18), [0, -36]);   // nearly dead ahead
  await place(2, ...bearing(40, 10), [0, -36]);   // outside the cone
  await page.keyboard.press('KeyT');
  await untilGame(async () => (await events('kill')).length > 0, 2);
  const alive = await run(() => window.__khanjar.mission.guards.slice(0, 3).map((g) => g.alive));
  check('soft-lock picks the victim nearest the camera line, ignoring one outside the cone', JSON.stringify(alive) === '[true,false,true]', alive);

  // --- Straight ahead without a victim: the knife lands in the world and can be recovered ------------------------------
  await fresh();
  await run(() => window.__khanjar.player.teleport(0, 0, -38, Math.PI)); // facing the south edge of the world: no crowd
  await park([]);
  await game.waitGame(0.3);
  await page.keyboard.press('KeyT');
  await untilGame(async () => (await events('knifeHit')).length > 0, 2);
  const land = (await events('knifeHit'))[0];
  check('with no victim the knife flies straight ahead and sticks', land && (land.target === 'ground' || land.target === 'wall') && land.at.z < -38, land);
  await game.waitGame(0.6);

  // --- Out of knives: nothing throws; a cache refills the kit -------------------------------------------------------------------
  await run(() => { window.__khanjar.mission.combat.rangedFire.kit.count = 0; });
  await game.waitGame(0.6);
  await page.keyboard.press('KeyT');
  await game.waitGame(0.5);
  check('with no knives, T throws nothing', (await events('throw')).length === 1);
  const cache = await run(async () => (await import('/src/game/outposts.ts')).KNIFE_CACHES[0]);
  await game.teleport(cache[0], cache[1], cache[2] - 2);
  await watch('{x: window.__khanjar.player.position.x, y: 1.2, z: window.__khanjar.player.position.z}', [-3, 1.6, -3.5]);
  await game.holdUntil(['KeyW'], (s) => s.z > cache[2] - 0.6, 3);
  await game.waitGame(0.3);
  const refilled = await state();
  await game.shot('w04-cache.png');
  check('a knife cache refills the kit to the maximum and is then emptied', refilled.knives === 5 && refilled.caches === 1, refilled);

  // --- Mini-map ---------------------------------------------------------------------------------------------------------------
  await fresh();
  await game.teleport(-4, 0, -4);
  await park([a0]);
  await place(0, 6, -2, [0, 0]);       // calm guard nearby
  await place(1, -8, 0, [0, 0]);
  await run(() => { window.__khanjar.mission.guards[1].brain.meter = 0.9; });
  await place(a0, 2, 8, [0, 0]);
  await hunt(a0);
  await run(() => { window.__khanjar.cameraOverride = undefined; });
  await game.waitGame(0.5);
  const visible = await run(() => {
    const el = document.querySelector('.kh-minimap');
    const r = el.getBoundingClientRect();
    return { shown: !el.classList.contains('kh-hidden'), right: window.innerWidth - r.right, top: r.top, w: r.width };
  });
  check('the mini-map sits top right, round-sized, and shows during play', visible.shown && visible.right < 40 && visible.top < 40 && visible.w > 150, visible);
  const ink = await mapPixels([63, 42, 24], 60);
  const arrow = await mapPixels([236, 201, 112], 30);
  const calm = await mapPixels([42, 74, 128], 40);
  const amber = await mapPixels([224, 165, 38], 40);
  const hunting = await mapPixels([176, 55, 31], 40);
  check('footprints are drawn (building ink on the dial)', ink.n > 800, ink);
  check('the player arrow is drawn (gold)', arrow.n > 60, arrow);
  check('guards show by state: calm (lapis), suspicious (amber), hunting archer (vermilion)', calm.n > 20 && amber.n > 20 && hunting.n > 20, { calm: calm.n, amber: amber.n, hunting: hunting.n });
  await game.shot('w05-minimap.png');
  const before1 = await mapSnapshot();
  await run(() => window.__khanjar.player.teleport(-4, 0, -4, Math.PI / 2));
  await game.waitGame(0.4);
  const after1 = await mapSnapshot();
  let diff = 0;
  for (let i = 0; i < before1.length; i += 4) if (Math.abs(before1[i] - after1[i]) + Math.abs(before1[i + 1] - after1[i + 1]) > 60) diff++;
  check('the map rotates with the camera', diff > 2500, { diff });
  await game.shot('w06-minimap-rotated.png');
  const rate = await run(async () => {
    const m = window.__khanjar.mission.minimap;
    const a = m.redraws;
    await new Promise((r) => setTimeout(r, 1000));
    return m.redraws - a;
  });
  check('the map redraws on a throttle (<= 35 Hz)', rate > 5 && rate <= 35, { rate });

  const audio = await run(() => ({ played: window.__khanjar.audio.playedCount, failed: window.__khanjar.audio.failed }));
  const heard = ['bow_draw', 'arrow_loose', 'arrow_thud', 'knife_throw', 'knife_stick'].filter((b) => (audio.played[b] ?? 0) > 0);
  check('the bow, arrow and knife sounds play (synthesised banks decode and fire)', heard.length === 5 && audio.failed.length === 0, { heard, failed: audio.failed });
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  failed = 0;
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  failed = (await game.finish()) || failed;
  process.exit(failed ? 1 : 0);
}
