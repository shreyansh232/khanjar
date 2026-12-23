// End-to-end melee: blades, stealth kills, open fights, blocks, counters, the brute, dodges, chain kills,
// death, escaping a chase and the crowd's panic. Fights are staged on the open street south of the
// bazaar: the player at (0, -32) facing north, the guard a few metres ahead. Run: node e2e/combat.e2e.mjs
import { bootGame } from './harness.mjs';

const game = await bootGame();
const { check, page, run } = game;
let failed = 1;

/** Restarts the mission and starts logging combat events into window.__ev. */
async function fresh() {
  await game.holdRestart();
  await game.waitState('stalk', 5000);
  await game.waitGame(0.2);
  await run(async () => {
    const { events } = await import('/src/core/events.ts');
    window.__ev ??= [];
    window.__ev.length = 0;
    const { timeWarp } = await import('/src/combat/timeWarp.ts');
    if (!window.__slowHooked) {
      window.__slowHooked = true;
      const slowMo = timeWarp.slowMo.bind(timeWarp);
      timeWarp.slowMo = (...a) => { window.__slowCalls++; slowMo(...a); };
    }
    window.__slowCalls = 0;
    if (window.__logging) return;
    window.__logging = true;
    const names = ['swing', 'windup', 'hit', 'kill', 'block', 'parry', 'counter', 'guardBreak', 'dodge', 'playerHurt',
      'weaponSwitch', 'combatStart', 'combatEnd', 'alert', 'shout', 'civilianScream', 'lostTrail'];
    for (const name of names) events.on(name, (p) => window.__ev.push({ name, ...p, t: window.__gameTime }));
  });
}

/** Guard `index` stands `gap` m in front of the player, facing him, provoked into a fight. */
async function faceOff(index, { gap = 2.2, passive = false, defend = 0.999, x = 0 } = {}) {
  await game.teleport(0, 0, -32);
  await run(({ index, gap, passive, defend, x }) => {
    const guard = window.__khanjar.mission.guards[index];
    guard.position.set(x, 0, -32 + gap);
    guard.faceToward({ x: 0, z: -40 }, 100);
    guard.fighter.rand = () => defend;
    if (passive) guard.fighter.beginAttack = () => false;
    else delete guard.fighter.beginAttack; // back to the class method after an earlier passive scene
    guard.provoke({ x: 0, z: -32 });
  }, { index, gap, passive, defend, x });
  await game.waitGame(0.3);
}

const events = (name) => run((name) => window.__ev.filter((e) => e.name === name), name);
const combat = () => run(() => {
  const c = window.__khanjar.mission.combat;
  return { inFight: c.inFight, weapon: c.weapon, health: c.health, lock: c.lockIndex };
});
const guard = (i) => run((i) => {
  const g = window.__khanjar.mission.guards[i];
  return { alive: g.alive, state: g.state, fight: g.fighter.state, health: g.fighter.health, windupLeft: g.fighter.windupLeft };
}, i);

/** Polls until guard `i` is about to land a blow (within `lead` s), up to `seconds` of game time. */
async function untilBlowDue(i, lead, seconds = 6) {
  const end = (await game.gameTime()) + seconds;
  while ((await game.gameTime()) < end) {
    if ((await guard(i)).windupLeft <= lead) return true;
    await page.waitForTimeout(10);
  }
  return false;
}

/** E from a step behind guard 0, 0.1 s after he is placed there and in the page: he is on his beat and soon out of reach. */
const strikeFromBehind = () => run(() => new Promise((done) => {
  const { player, mission } = window.__khanjar;
  const guard = mission.guards[0];
  player.teleport(0, 0, -32, 0);
  guard.position.set(0, 0, -31);
  guard.faceToward({ x: 0, z: 0 }, 100);
  const at = window.__gameTime + 0.1;
  const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
  window.__onFrame = () => {
    if (window.__gameTime < at) return;
    key('keydown');
    window.__onFrame = () => { key('keyup'); window.__onFrame = undefined; done(); };
  };
}));

/**
 * Taps Space in the page on the very frame guard 0's blow is `lead` s away: a key sent from here arrives late on a busy
 * machine. `left` then brings the blow that close. Told after 0.6 s, before he can strike again: whether the blow came,
 * his health and how often he rolled.
 */
const dodgeWhenDue = (lead, left) => run(([lead, left]) => new Promise((done) => {
  const { mission } = window.__khanjar;
  const { fighter } = mission.guards[0];
  const giveUp = window.__gameTime + 6;
  const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
  const end = (told) => { window.__onFrame = undefined; done(told); };
  let pressed = null;
  window.__onFrame = () => {
    const now = window.__gameTime;
    if (pressed === null && fighter.windupLeft > lead) {
      if (now > giveUp) end({ due: false });
    } else if (pressed === null) {
      if (left) fighter.timer = left;
      key('keydown');
      pressed = now;
    } else {
      key('keyup');
      if (now > pressed + 0.12) window.__khanjar.timeScale = 1;
      if (now > pressed + 0.6) end({ due: true, health: mission.combat.health, dodged: window.__ev.filter((e) => e.name === 'dodge').length });
    }
  };
}), [lead, left]);

async function untilGame(pred, seconds) {
  const end = (await game.gameTime()) + seconds;
  while ((await game.gameTime()) < end) {
    if (await pred()) return true;
    await page.waitForTimeout(30);
  }
  return pred();
}

try {
  await game.begin();
  await fresh();

  // Blades: Q draws the talwar into the hand, Q again puts it back for the khanjar.
  const props = () => run(() => {
    const root = window.__khanjar.player.character.root;
    return { talwar: root.getObjectByName('talwar_hand').visible, khanjar: root.getObjectByName('khanjar_hand').visible };
  });
  const start = await combat();
  await page.keyboard.press('KeyQ');
  await game.waitGame(0.1);
  const drawn = { ...(await combat()), ...(await props()) };
  await page.keyboard.press('KeyQ');
  await game.waitGame(0.1);
  const sheathed = { ...(await combat()), ...(await props()) };
  check('Q switches khanjar -> talwar (sword in hand) -> khanjar',
    start.weapon === 'khanjar' && drawn.weapon === 'sword' && drawn.talwar && !drawn.khanjar
      && sheathed.weapon === 'khanjar' && !sheathed.talwar && (await events('weaponSwitch')).length === 2,
    { drawn, sheathed });
  await game.shot('c01-talwar-drawn.png');

  // Stealth: the khanjar from behind kills an unaware guard outright.
  await strikeFromBehind();
  await game.waitGame(1);
  const stealthKill = (await events('kill'))[0];
  check('khanjar from behind kills an unaware guard in one strike', !(await guard(0)).alive && stealthKill?.stealth === true,
    stealthKill ?? { guard: await guard(0), ...(await combat()) });
  check('a lone stealth kill does not trigger slow-motion', (await run(() => window.__slowCalls)) === 0);

  // Open fight: a plain talwar cut wounds but doesn't kill.
  await fresh();
  await faceOff(0, { passive: true });
  const fight = await combat();
  await page.keyboard.press('KeyE');
  await game.waitGame(0.6);
  const cut = await guard(0);
  check('a fight starts with the talwar drawn and the guard locked', fight.inFight && fight.weapon === 'sword' && fight.lock === 0, fight);
  check('open fight: one plain hit wounds, does not kill', cut.alive && cut.health < 100, cut);
  await game.shot('c02-open-fight.png');

  // The enemy telegraphs (wind-up), then his blow hurts.
  await fresh();
  await faceOff(0, { gap: 2.6 });
  const hurt = await untilGame(async () => (await combat()).health < 100, 6);
  const windup = (await events('windup'))[0];
  const hurtEvent = (await events('playerHurt'))[0];
  check('enemy winds up, then the blow lands and hurts',
    hurt && windup && hurtEvent && hurtEvent.t - windup.t >= 0.5, { windup: windup?.t, hurt: hurtEvent?.t });

  // Holding block turns the blow aside.
  await fresh();
  await faceOff(0, { gap: 2.6 });
  await page.keyboard.down('KeyF');
  const parried = await untilGame(async () => (await events('parry')).length > 0, 6);
  // Read before the picture: held long enough his guard gives way, and a slow picture leaves time for more blows.
  const first = { ...(await combat()), blows: (await events('parry')).map((e) => ({ broken: e.broken })) };
  await game.shot('c03-block.png');
  await page.keyboard.up('KeyF');
  check('block negates the damage', parried && first.health === 100, first);

  // Counter-kill: attack while blocking as the blow is about to land.
  await fresh();
  await faceOff(0, { gap: 2.6 });
  await page.keyboard.down('KeyF');
  await game.waitGame(0.3);
  const due = await untilBlowDue(0, 0.3);
  await page.keyboard.press('KeyE');
  await game.waitGame(1.4);
  await page.keyboard.up('KeyF');
  const countered = (await events('kill')).find((k) => k.how === 'counter');
  check('counter in the window kills a regular guard', due && !(await guard(0)).alive && countered && (await combat()).health === 100,
    { due, guard: await guard(0), kills: await events('kill') });
  check('a counter triggers slow-motion', (await run(() => window.__slowCalls)) >= 1);
  await game.shot('c04-counter.png');

  // The brute: a counter attempt fails and his blow smashes through the block; a shove opens him.
  await fresh();
  await faceOff(1, { gap: 2.6 });
  await page.keyboard.down('KeyF');
  await untilBlowDue(1, 0.3);
  await page.keyboard.press('KeyE');
  await game.waitGame(0.8);
  await page.keyboard.up('KeyF');
  const bruteAfter = await guard(1);
  check('the brute cannot be countered (his blow breaks the block)',
    bruteAfter.alive && (await events('counter')).length === 0 && (await combat()).health < 100, bruteAfter);
  await untilGame(async () => (await guard(1)).fight === 'ready' || (await guard(1)).fight === 'windup', 4);
  await page.keyboard.press('KeyG');
  const staggered = await untilGame(async () => (await guard(1)).fight === 'stagger', 1);
  const bruteHealth = (await guard(1)).health;
  await page.keyboard.press('KeyE');
  await game.waitGame(0.5);
  const opened = await guard(1);
  check('a guard break staggers the brute and opens him to hits',
    staggered && opened.health < bruteHealth && (await events('guardBreak'))[0]?.staggered === true, { staggered, opened });
  await game.shot('c05-brute-broken.png');

  // Dodge timing sweep: pressing from 0.3 s down to the last 0.01 s before the blow lands always avoids it.
  const sweep = [];
  for (const lead of [0.3, 0.15, 0.1, 0.05, 0.02, 0.01]) {
    await fresh();
    await faceOff(0, { gap: 2.6 });
    await run(() => { window.__khanjar.timeScale = 0.1; });
    sweep.push({ lead, ...(await dodgeWhenDue(lead)) });
  }
  // The hardest case: the press and the blow are processed in the same frame.
  await fresh();
  await faceOff(0, { gap: 2.6 });
  sweep.push({ lead: 'same frame', ...(await dodgeWhenDue(0.3, 0.002)) });
  check('dodging avoids the blow however late (0.3 s .. same frame as impact)',
    sweep.every((r) => r.health === 100 && r.dodged === 1), sweep);

  // A dodge also cancels the recovery of a strike just thrown.
  await fresh();
  await faceOff(0, { gap: 2.6, passive: true });
  await page.keyboard.press('KeyE');
  await game.waitGame(0.3);
  await page.keyboard.press('Space');
  await game.waitGame(0.1);
  check('a dodge cancels a swing in progress', (await events('dodge')).length === 1, await events('dodge'));

  // The khanjar is a quick, deadly blade: a regular falls to mashed attacks within ~4 s of an open fight.
  const times = [];
  for (let trial = 0; trial < 5; trial++) {
    await fresh();
    await faceOff(0, { gap: 2.2 });
    await run(() => { window.__khanjar.mission.guards[0].fighter.rand = Math.random; });
    await page.keyboard.press('KeyQ');
    const t0 = await game.gameTime();
    for (let i = 0; i < 40 && (await guard(0)).alive; i++) {
      await page.keyboard.press('KeyE');
      await game.waitGame(0.22);
    }
    times.push(+((await game.gameTime()) - t0).toFixed(2));
  }
  times.sort((x, y) => x - y);
  check('khanjar kills a regular in an open fight within ~4 s (median of 5)', times[2] <= 4, { times });

  // A kill streak has to be earned. An ordinary kill does not open one: the next man, his blade up, survives a strike.
  await fresh();
  await faceOff(0, { passive: true });
  await faceOff(2, { passive: true, defend: 0, x: 1.4, gap: 1.8 });
  await run(() => { window.__khanjar.mission.guards[0].fighter.health = 10; });
  await page.keyboard.press('KeyE');
  await untilGame(async () => !(await guard(0)).alive, 2);
  await game.waitGame(1);
  await page.keyboard.press('KeyE');
  await game.waitGame(0.8);
  const plain = (await events('kill')).map((k) => k.how);
  check('a finisher does not open a chain of kills', plain.join(',') === 'finisher' && (await guard(2)).alive, plain);

  // One clean counter does, and the chain ends after two more.
  await fresh();
  await faceOff(0, { gap: 2.6 });
  await page.keyboard.down('KeyF');
  await game.waitGame(0.3);
  await untilBlowDue(0, 0.3);
  await run(() => {
    window.__khanjar.mission.guards.slice(2, 5).forEach((g, i) => {
      g.fighter.beginAttack = () => false;
      g.fighter.rand = () => 0;
      g.position.set(1.2 * (i - 1), 0, -29.4);
      g.provoke({ x: 0, z: -32 });
    });
  });
  await page.keyboard.press('KeyE');
  await page.keyboard.up('KeyF');
  await untilGame(async () => (await events('kill')).length > 0, 2);
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('KeyE');
    await game.waitGame(0.2);
  }
  const chain = (await events('kill')).map((k) => k.how);
  check('a counter-kill opens a chain of two more kills, no further', chain.slice(0, 3).join(',') === 'counter,streak,streak' && !chain.slice(3).includes('streak'), chain);
  await game.shot('c06-streak.png');

  // Mashing strike is no answer to three guards.
  await fresh();
  await faceOff(0, { gap: 2.4 });
  await faceOff(2, { gap: 2.6, x: -2 });
  await faceOff(3, { gap: 2.6, x: 2 });
  await run(() => { for (const g of window.__khanjar.mission.guards) g.fighter.rand = Math.random; });
  const mashEnd = (await game.gameTime()) + 12;
  while ((await game.gameTime()) < mashEnd && (await combat()).health > 0) {
    await page.keyboard.press('KeyE');
    await game.waitGame(0.15);
  }
  const standing = await run(() => [0, 2, 3].filter((i) => window.__khanjar.mission.guards[i].alive).length);
  check('mashing strike does not clear three guards', standing > 0, { standing, health: (await combat()).health, kills: (await events('kill')).map((k) => k.how) });

  // Civilians flee after a kill.
  await fresh();
  await strikeFromBehind();
  await game.waitGame(0.8);
  const fleeing = await run(() => window.__khanjar.mission.fleeing);
  check('civilians scream and flee after a kill', fleeing > 0 && (await events('civilianScream')).length > 0, { fleeing });
  await game.shot('c07-crowd-flees.png');

  // A guard is after him, too far off to strike, and the mark stands at arm's length: the strike is the mark's.
  await fresh();
  await faceOff(0, { gap: 6 });
  await run(() => {
    const { guards, target } = window.__khanjar.mission;
    for (const still of [guards[0], target]) still.update = () => undefined;
    target.position.set(0, 0, -31);
  });
  await game.waitGame(0.4);
  const chased = await run(() => ({
    inFight: window.__khanjar.mission.combat.inFight,
    prompt: [...document.querySelectorAll('.kh-prompt:not(.kh-hidden)')].map((e) => e.textContent).join(),
  }));
  await page.keyboard.press('KeyE');
  const struck = await game.waitState('escape', 5000);
  check('a strike reaches the mark while the guards are far off', chased.inFight && /Strike/.test(chased.prompt) && struck, { ...chased, struck });
  await run(() => { const { guards, target } = window.__khanjar.mission; delete guards[0].update; delete target.update; });

  // A guard at two metres does not take the strike from the mark a metre in front: prompt and E are both the mark's.
  await fresh();
  await faceOff(0, { passive: true });
  const between = await run(() => new Promise((done) => {
    const { player, mission } = window.__khanjar;
    const guard = mission.guards[0];
    for (const still of [guard, mission.target]) still.update = () => undefined;
    player.teleport(0, 0, -32, 0);
    mission.target.position.set(0, 0, -31);
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
    const at = window.__gameTime + 0.15;
    window.__onFrame = () => {
      guard.position.set(0.3, 0, -30); // held at his two metres: the fight would walk him round
      if (window.__gameTime < at) return;
      const prompt = [...document.querySelectorAll('.kh-prompt:not(.kh-hidden)')].map((e) => e.textContent).join();
      const seen = { prompt, inFight: mission.combat.inFight, lock: mission.combat.lockIndex };
      key('keydown');
      window.__onFrame = () => { key('keyup'); window.__onFrame = undefined; done(seen); };
    };
  }));
  const taken = await game.waitState('escape', 5000);
  check('a guard at 2 m does not take the strike from the mark at 1 m', between.inFight && between.lock === 0
    && /Strike/.test(between.prompt) && taken && (await guard(0)).alive, { ...between, taken });
  await run(() => { const { guards, target } = window.__khanjar.mission; delete guards[0].update; delete target.update; });

  // Escaping: out of sight for ~5 s and the hunter gives up the chase.
  await fresh();
  await game.teleport(0, 0, -32);
  await run(() => window.__khanjar.mission.guards[0].alert({ x: 0, z: -32 }));
  await game.teleport(22, 7.2, 34);
  const escaped = await untilGame(async () => (await guard(0)).state !== 'alert', 8);
  check('breaking line of sight escapes the chase', escaped && (await events('lostTrail')).length > 0, await guard(0));

  // A three-guard fight with the HUD, for the record.
  await fresh();
  await faceOff(0, { gap: 2.6 });
  await faceOff(2, { gap: 3, x: -2.4 });
  await faceOff(3, { gap: 3, x: 2.4 });
  await game.waitGame(1.5);
  await game.shot('c08-three-guards.png');
  await page.keyboard.press('KeyE');
  await game.waitGame(0.2);
  await game.shot('c09-three-guards-strike.png');
  const three = await run(() => window.__khanjar.mission.guards.filter((g) => g.engaged).length);
  check('three guards engage at once', three >= 3, { three });

  // Death: standing still against the brute and a guard ends the contract.
  await faceOff(1, { gap: 2.6 });
  const fallen = await game.waitState('failed', 30_000);
  check('the player dies under their blows -> mission failed', fallen, await combat());
  await game.waitGame(0.5);
  await game.shot('c10-fallen.png');
  await game.holdRestart();
  check('restart after death', await game.waitState('stalk', 5000) && (await combat()).health === 100);

  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  failed = 0;
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  failed = (await game.finish()) || failed;
  process.exit(failed ? 1 : 0);
}
