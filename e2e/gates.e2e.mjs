// Steps six and eight, played at the two gates: in past the sentry under a load on Mukund's seal, told to keep back
// without one, the talk broken off, the porter found out inside; then the word at the inner gate, with it and without.
// Run: node e2e/gates.e2e.mjs [main] [inner]   (both by default).
import { bootGame } from './harness.mjs';
import { qilaPlay } from './tools/qilaPlay.mjs';
import { travel } from './tools/travel.mjs';

const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ['main', 'inner'];
const WEST = -Math.PI / 2;
/** In the ward well off the porters' way, clear of every wall. */
const OFF_THE_WAY = [-95, 0, -5];

/** The main gate. `gate`: the game's own lines and distances (porterRules.ts). */
async function mainGate(t) {
  const { game, at, listen, heard, inOrder, now, wait, holdKey, click, takeUp, manOf, dieAndGoOn } = t;
  const { check, page, run } = game;
  const table = (name) => game.table('/src/game/porterRules.ts', name);
  const [talk, keepBack, letGo, stopsAt, porter] = await Promise.all(['PASS_TALK', 'KEEP_BACK', 'LET_GO', 'STOPS_AT', 'PORTER'].map(table));
  const said = talk.map((line) => line.text);
  const sentry = await manOf('sentry');
  const roused = () => run((i) => window.__khanjar.mission.guards[i].aware, sentry);
  const comeTo = () => at(stopsAt + 2.5, 0, 0, WEST);
  const seeing = () => game.setInvulnerable(true, { blind: false });
  const anyRoused = () => run(() => window.__khanjar.mission.guards.some((g) => g.aware));
  const walkIn = (pred, seconds = letGo + 15) => holdKey('KeyW', pred, seconds);
  async function fresh({ pass = true } = {}) {
    await game.restart();
    if (pass) await game.givePass();
    await game.waitGame(0.3);
  }

  await seeing();
  await fresh();
  await listen();
  check('a sack on the maidan goes up on his shoulder', await takeUp(), await now());
  await comeTo();
  const inside = await walkIn((s) => s.step === 'cart');
  check('under a load the sentry stops him, reads the seal and lets him go', inside.step === 'cart' && inside.carrying && await inOrder(said), { inside, lines: await heard() });
  check('and the sentry is not roused', !(await roused()));

  await game.setInvulnerable(true);
  await at(...OFF_THE_WAY, WEST);
  const warned = await wait((s) => s.warning !== null, 2);
  check('inside, off the porters’ way, he is warned', /porters’ way/.test(warned.warning ?? ''), warned);
  const found = await wait((s) => /Not taken/.test(s.warning ?? ''), porter.grace + 2);
  check('and staying off it he is found out', /Not taken for a porter\./.test(found.warning ?? ''), found);

  await at(-55, 0, 0, WEST);
  await seeing();
  await game.waitGame(1);
  await listen();
  await comeTo();
  const again = await walkIn((s) => s.x < -78);
  check('heard once, with a load he is let by without a word', again.x < -78 && !(await heard()).includes(said[0]) && !(await roused()), { again, lines: await heard() });

  await fresh();
  await comeTo();
  await listen();
  // Only until he is told: a few metres on is the gateway itself, and there is no turning round from there.
  await walkIn((s) => s.x < stopsAt - 0.3, 3);
  const told = await heard();
  await holdKey('KeyS', (s) => s.x > stopsAt + 1, 3);
  await game.waitGame(4);
  check('without a load he is told to keep back, and turning round in time is enough', told.includes(keepBack) && !(await roused()), told);
  await walkIn(() => false, 6);
  check('coming on all the same raises the alarm', await roused());

  await fresh({ pass: false });
  await takeUp();
  await comeTo();
  await listen();
  await walkIn(() => false, 8);
  const lines = await heard();
  check('with a sack and no pass he is kept back, no seal is read, and the alarm goes up', lines.includes(keepBack) && !lines.includes(said[0]) && await roused(), lines);

  await fresh();
  await takeUp();
  await comeTo();
  await listen();
  await walkIn(() => false, 3);
  await holdKey('KeyS', (s) => s.x > stopsAt + 1.5, 4);
  await game.waitGame(1);
  const broken = await heard();
  await listen();
  await walkIn(() => false, 3);
  check('walking off breaks the talk off, and it begins afresh', broken[0] === said[0] && !broken.includes(said.at(-1)) && (await heard())[0] === said[0], { broken, after: await heard() });
  await page.keyboard.press('KeyE');
  await game.waitGame(0.5);
  check('E during the talk does nothing', (await now()).carrying && !(await roused()), await now());
  await click();
  await game.waitGame(2);
  const struck = await run((i) => !window.__khanjar.mission.guards[i].idle, sentry);
  check('a click is a strike: the load falls and the sentry is not left at his post', !(await now()).carrying && struck, { struck, roused: await anyRoused() });

  await fresh();
  const drops = [];
  for (const [how, keys] of [['E', ['KeyE']], ['running', ['ShiftLeft', 'KeyW']], ['jumping', ['Space']]]) {
    await takeUp();
    await at(-55, 0, 8, WEST);
    const before = (await now()).goal;
    for (const key of keys) await page.keyboard.down(key);
    await game.waitGame(0.6);
    for (const key of keys) await page.keyboard.up(key);
    await game.waitGame(1.5);
    const after = await now();
    drops.push({ how, before, carrying: after.carrying, goal: after.goal });
  }
  check('E, running or jumping puts the load down, and the mark goes from the gate back to a sack',
    drops.every((d) => /gate/i.test(d.before ?? '') && !d.carrying && /load/.test(d.goal ?? '')), drops);

  await takeUp();
  await game.waitGame(3);
  await dieAndGoOn();
  const back = await now();
  check('after a fall under a load he goes on with it up', back.carrying && back.step === 'enter', back);
}

/** The inner gate. Only the two who keep it see him: the rest of the fort is not what is under test. */
async function innerGate(t) {
  const { game, at, listen, heard, inOrder, now, wait, holdKey, click, manOf, takeUp, dieAndGoOn } = t;
  const { check, page, run } = game;
  const table = (name) => game.table('/src/game/wordRules.ts', name);
  const [word, challenge, talk, letBy] = await Promise.all(['WORD', 'CHALLENGE', 'WORD_TALK', 'LET_BY'].map(table));
  const front = await manOf('inner');
  const post = await game.table('/src/game/places.ts', 'INNER_GATE_FRONT');
  await run((i) => {
    for (const g of window.__khanjar.mission.guards.slice(i, i + 2)) { g.update = g.__update; delete g.hear; }
  }, front);
  const before = [post.x + 1.8, 0, 0];
  /** To `off` m north of wherever the man at the gate stands now. */
  const fromHim = (off) => run(([i, off]) => {
    const { player, mission } = window.__khanjar;
    const { x, z } = mission.guards[i].position;
    player.teleport(x, 0, z + off, -Math.PI / 2);
  }, [front, off]);
  const offered = async () => /Give the word/.test((await now()).action ?? '');
  /** Before the gate, near enough to be hailed, with or without the word. */
  async function come({ knows = true } = {}) {
    await game.restart();
    await game.givePass();
    await run((knows) => { window.__khanjar.mission.word = knows; }, knows);
    await listen();
    await at(...before, WEST);
  }
  const hailed = (seconds = 4) => wait((s) => /Give the word/.test(s.action ?? ''), seconds);
  async function give() {
    await hailed();
    await page.keyboard.press('KeyE');
  }
  await come();
  const asked = await hailed();
  check('with the word he is challenged, and E offers to give it', /Give the word/.test(asked.action ?? '') && (await heard()).includes(challenge[0].text), asked);
  await page.keyboard.press('KeyE');
  await game.waitGame(2);
  await page.keyboard.press('KeyE');
  await game.waitGame(letBy);
  check('the answer is heard out, E in the middle of it doing nothing', await inOrder(talk.map((line) => line.text)), await heard());
  check('as he stands aside no strike is offered on him: one E too many is no killing', (await now()).strike === null, await now());
  const through = await holdKey('KeyW', (s) => s.step === 'strike', 15);
  const calm = await run((i) => window.__khanjar.mission.guards.slice(i, i + 2).every((g) => !g.aware), front);
  check('he stands aside, and walking on past the man behind raises nothing', through.step === 'strike' && calm, through);

  await come({ knows: false });
  await game.waitGame(2);
  check('without the word nobody asks for it', !(await offered()) && !(await heard()).includes(challenge[0].text), await now());

  await come();
  await hailed();
  await game.waitGame(word.patience + 1);
  check('kept silent too long, he is waited for no more', !(await offered()), await now());
  await fromHim(word.forget + 4);
  await game.waitGame(1);
  await at(...before, WEST);
  check('gone far enough off, he is challenged again', /Give the word/.test((await hailed()).action ?? ''));

  await come();
  await give();
  await game.waitGame(1);
  // Nearer the hail than the break: he walks back to his beat meanwhile, and must not be brought within the break.
  await fromHim((word.breakOff + 3 * word.hail) / 4);
  await game.waitGame(1);
  check('gone from him in the middle of the talk it breaks off, and he is not asked from there', !(await offered()), await now());
  await fromHim(word.breakOff - 2.5);
  // He is hailed only once the man sees him, and that man may be walking his beat with his back turned: give him a whole leg of it.
  check('come back, he is asked again', /Give the word/.test((await hailed(14)).action ?? ''), await now());

  await run((i) => {
    const { player, mission } = window.__khanjar;
    const g = mission.guards[i].position;
    player.teleport(g.x + 1.3, 0, g.z, -Math.PI / 2);
  }, front);
  await game.waitGame(0.3);
  await click();
  await game.waitGame(0.6);
  check('a click while he asks is a strike', await run((i) => { const g = window.__khanjar.mission.guards[i]; return !g.alive || g.aware; }, front));

  await come();
  await at(-104, 0, 2, WEST);
  const kept = await wait((s) => s.checkpoint !== null, 6);
  await dieAndGoOn();
  check('fallen, he still has the word', (await now()).word, { kept, now: await now() });
  await game.restart();
  check('started over, he does not', !(await now()).word);

  // Nobody sets him down at the gate: from beside the magazine he walks to it on his own keys, under everybody's eyes.
  await game.setInvulnerable(true, { blind: false });
  await game.restart();
  await game.givePass();
  await run(() => { window.__khanjar.mission.word = true; });
  await game.waitGame(0.3);
  await takeUp();
  await at(-115, 0, 7.4, WEST);
  await listen();
  await run(() => {
    window.__noticed = 0;
    window.__watch = setInterval(() => {
      for (const g of window.__khanjar.mission.guards) if (g.alive) window.__noticed = Math.max(window.__noticed, g.aware ? 1 : g.suspicion ?? 0);
    }, 100);
  });
  const walk = (...legs) => travel(page, legs.map(([x, z]) => ({ to: [x, z], gait: 'walk' })), { seconds: 30 });
  const came = await walk([-118.9, 7.2], [-121.4, 5], [-120.9, 1.4]);
  const offer = await hailed(14);
  const noticed = () => run(() => +window.__noticed.toFixed(2));
  check('on foot under a load from the magazine he is asked at the gate, unnoticed', came.ok && offer.carrying && /Give the word/.test(offer.action ?? '') && await noticed() <= 0.05, { came, offer, noticed: await noticed() });
  await page.keyboard.press('KeyE');
  await game.waitGame(letBy + 1);
  const on = await walk([-126.5, 0], [-132, 0]);
  await game.waitGame(3);
  await run(() => clearInterval(window.__watch));
  check('let by, he walks through into the palace and nobody notices him', on.ok && await inOrder(talk.map((line) => line.text)) && await noticed() <= 0.05, { on, noticed: await noticed(), now: await now() });
}

const PLAYS = { main: mainGate, inner: innerGate };
let failed = 0;
for (const part of PARTS) {
  const game = await bootGame({ limit: 420 });
  try {
    await game.begin();
    await game.setInvulnerable(true);
    await PLAYS[part]({ game, ...qilaPlay(game) });
    game.check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  } catch (err) {
    game.check('the part ran to the end', false, String(err));
  } finally {
    failed += await game.finish();
  }
}
process.exitCode = failed;
