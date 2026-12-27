// The whole contract played once, from the pigeon to the last page, by the main road: every part with the player's own
// keys, teleports only between parts. It says whether the parts hold together; each part's own suite says the rest.
// The first part that does not come off ends the run, for nothing after it could be trusted.
// Run: node e2e/whole.e2e.mjs
import { bootGame, SHOTS } from './harness.mjs';
import { chaseNow, giveChase } from './tools/chasePlay.mjs';
import { clerkPlay } from './tools/clerkPlay.mjs';
import { qilaPlay } from './tools/qilaPlay.mjs';
import { shadow } from './tools/shadow.mjs';
import { travel } from './tools/travel.mjs';

const WEST = -Math.PI / 2;
/** Where a man stands in the street to hear the porters. */
const LISTENING_AT = [3.6, 0, 1.2];
const YARD_DOOR = [-22.6, -86.4];
/** Far enough down the bazaar that nobody of the hunt is near. */
const IN_THE_CITY = { x: -20, z: 0 };
const walking = (points) => points.map((to) => ({ to, gait: 'walk' }));
/** The last steps to a thing or a man, straight at it, until `reach` m short: the walk there stops too soon. */
const upTo = (game, x, z, reach) => travel(game.page, [{ to: [x, z], gait: 'walk', until: `Math.hypot(p.position.x - ${x}, p.position.z - ${z}) < ${reach}` }]);

// Steps one to five ---------------------------------------------------------------------------------------------------
async function pigeon({ c }) {
  await c.record();
  await c.sendThePigeon();
  const s = await c.wait((s) => s.step === 'clerk' && s.slip !== null, 8);
  return ['the pigeon flies, and the slip sends him after the clerk', s.step === 'clerk' && /asks for passes now/.test(s.slip ?? ''), s];
}

async function crossing({ c }) {
  await c.at(...LISTENING_AT);
  const s = await c.wait((s) => s.step === 'follow', 45);
  const heard = await c.heardOut((await c.recorded()).lines, 'clerk');
  return ['at the crossing the porters are heard out and the clerk is known', s.step === 'follow' && heard, s];
}

async function tail({ game, c }) {
  const followed = await shadow(game.page);
  const s = await c.now();
  return ['followed on foot, he leads to his courtyard', s.step === 'courtyard' && !followed.lost && followed.doubt < 1, { followed, s }];
}

async function courtyard({ game, c }) {
  await c.walkTo(...YARD_DOOR, 40);
  await c.wait((s) => s.objective?.startsWith('Lift'), 60);
  const heard = await c.heardOut((await c.recorded()).lines, 'court');
  await c.closeOn(1.4);
  await c.wait((s) => /Lift the pass/.test(s.action ?? ''), 4);
  await game.page.keyboard.press('KeyE');
  const s = await c.wait((s) => s.step === 'chase', 6);
  return ['he hears them out from the door and lifts the pass, and the runner is off', heard && s.hasPass && s.step === 'chase', { heard, s }];
}

async function chase({ game, q }) {
  const run = await giveChase(game);
  const caught = await chaseNow(game);
  const talk = await game.table('/src/game/runnerLines.ts', 'CATCH_TALK');
  await q.wait((s) => s.step !== 'chase', talk.at(-1).until + 4);
  await game.waitGame(0.5);
  await game.page.keyboard.press('KeyE'); // the letter, put away
  await game.waitGame(0.5);
  const s = await q.now();
  return ['free-running after the runner, he catches him, and the west road is next', caught.letter && !caught.warned && ['approach', 'enter'].includes(s.step), { run, caught, s }];
}

// Steps six to eight --------------------------------------------------------------------------------------------------
async function gate({ game, q }) {
  const stopsAt = await game.table('/src/game/porterRules.ts', 'STOPS_AT');
  const talk = await game.table('/src/game/porterRules.ts', 'PASS_TALK');
  await game.setInvulnerable(true, { blind: false });
  await q.takeUp();
  await q.listen();
  const through = await travel(game.page, walking([[stopsAt + 3, 0], [-84, 1.4]]), { seconds: 60 });
  const read = await q.inOrder(talk.map((line) => line.text));
  const s = await q.now();
  return ['under a load, on the clerk’s pass, the sentry lets him in', read && s.carrying && s.step === 'cart', { through, s, heard: await q.heard() }];
}

async function porters({ game, q }) {
  const way = await travel(game.page, walking([[-88, 1.4], [-98, 1.6], [-103, 8.3], [-115, 8.3]]), { seconds: 30 });
  const aware = await game.run(() => window.__khanjar.mission.guards.filter((g) => g.alive && g.aware).length);
  const s = await q.now();
  await game.page.keyboard.press('KeyE'); // the sack, put down
  await game.waitGame(1.5);
  return ['keeping with the porters he comes to the magazine unchallenged', way.ok && s.carrying && aware === 0, { way, aware, s }];
}

async function sacks({ game, c, q }) {
  const at = await game.table('/src/game/places.ts', 'SACKS');
  await game.setInvulnerable(true);
  await c.walkTo(at.x, at.z - 3, 40);
  await upTo(game, at.x, at.z, 1.5);
  await q.wait((s) => /Look in the sacks/.test(s.action ?? ''), 4);
  await game.page.keyboard.press('KeyE');
  await game.waitGame(14);
  const seen = await game.run(() => window.__khanjar.mission.deeds.has('sacks'));
  return ['in the magazine he sees what came in on the forty-first cart', seen, await q.now()];
}

async function well({ game, c, q }) {
  const walked = await c.walkTo(-95, 1, 60);
  const s = await q.wait((s) => s.word, 60);
  return ['by the well he has tonight’s word, and the inner gate is next', s.word && s.step === 'palace' && /inner gate/i.test(s.goal ?? ''), { walked: walked.out, s }];
}

async function innerGate({ game, q }) {
  const post = await game.table('/src/game/places.ts', 'INNER_GATE_FRONT');
  const talk = await game.table('/src/game/wordRules.ts', 'WORD_TALK');
  const front = await q.manOf('inner');
  await game.run((i) => {
    for (const g of window.__khanjar.mission.guards.slice(i, i + 2)) { g.update = g.__update; delete g.hear; }
  }, front);
  await q.listen();
  await q.at(post.x + 1.8, 0, 0, WEST);
  await q.wait((s) => /Give the word/.test(s.action ?? ''), 6);
  await game.page.keyboard.press('KeyE');
  await game.waitGame((await game.table('/src/game/wordRules.ts', 'LET_BY')) + 1);
  const s = await q.holdKey('KeyW', (s) => s.step === 'strike', 15);
  const given = await q.inOrder(talk.map((line) => line.text));
  return ['he gives the word and is let into the palace', given && s.step === 'strike', { s, heard: await q.heard() }];
}

// Steps nine to twelve ------------------------------------------------------------------------------------------------
async function desk({ game, q }) {
  const { letsGo } = await game.table('/src/game/holdTalk.ts', 'MOMENTS');
  await game.setInvulnerable(true);
  await q.eFromBehind('nathu');
  const held = await q.wait((s) => s.holding, 1);
  const s = await q.wait((s) => !s.holding, letsGo + 5);
  return ['he takes the man at the desk, hears where the other is and lets him go', held.holding && s.deskDone && !s.nathuDead && s.step === 'hall', { held, s }];
}

async function letter({ game, c, q }) {
  const [x, z] = (await game.table('/src/world/fortPalaceRooms.ts', 'DAFTAR')).desk;
  await c.walkTo(x, z - 3, 40);
  await upTo(game, x, z, 1.6);
  const offer = await q.wait((s) => /Send him the letter/.test(s.action ?? ''), 4);
  await game.page.keyboard.press('KeyE');
  await c.walkTo(x - 4, z - 4, 20);
  await q.speed(3);
  const end = (await game.gameTime()) + 90;
  let come = false;
  while (!come && (await game.gameTime()) < end) {
    await game.page.waitForTimeout(100);
    come = await game.run(() => window.__khanjar.mission.target.arrived);
  }
  await q.speed(1);
  // Up behind him from the south, so that he ends facing the man at the desk.
  await c.walkTo(x, z - 3, 20);
  await upTo(game, x, z, 1.3);
  await game.page.keyboard.press('KeyE');
  const dead = await game.waitState('escape', 8000);
  return ['the letter brings Mukund to his desk, and there he is struck', come && dead, { offer: offer.action, come, s: await q.now() }];
}

async function book({ game, q }) {
  await q.wait((s) => /Take the book/.test(s.action ?? ''), 8);
  await game.page.keyboard.press('KeyE');
  await game.waitGame(0.5);
  const taken = await game.run(() => window.__khanjar.mission.deeds.has('ledger'));
  return ['the book is taken from him', taken, await q.now()];
}

async function wayOut({ c, q }) {
  const out = await c.walkTo(-60, 0, 150);
  const s = await q.wait((s) => /outside the walls/.test(s.checkpoint ?? ''), 6);
  return ['he walks out of the qila by the gate', out.out && s.x > -73, { out, s }];
}

async function loseThem({ game, c, q }) {
  const seconds = await game.table('/src/game/huntRules.ts', 'LOSE_SECONDS');
  const away = await c.walkTo(IN_THE_CITY.x, IN_THE_CITY.z, 60);
  const phase = () => game.run(() => document.querySelector('.kh-lost:not(.kh-hidden)')?.dataset.phase ?? null);
  const end = (await game.gameTime()) + seconds + 8;
  while ((await phase()) !== 'lost' && (await game.gameTime()) < end) await game.page.waitForTimeout(200);
  return ['down in the bazaar he loses them', (await phase()) === 'lost', { away: away.out, bar: await phase(), s: await q.now() }];
}

async function lastPage({ game, q }) {
  const loft = await game.table('/src/world/layout.ts', 'SAFEHOUSE');
  await q.at(loft.x, loft.y + 0.5, loft.z);
  const over = await game.waitState('complete', 15_000);
  const facts = await game.run(() => window.__khanjar.mission.facts);
  const page = await game.run(() => {
    const screen = document.querySelector('.kh-screen[data-ending]');
    return { title: screen?.querySelector('.kh-end-title')?.textContent, text: screen?.textContent ?? '' };
  });
  await game.shot('whole-last-page.png');
  const told = page.title === 'The First Name' && /In by\s*the gate/.test(page.text) && !/Nathu/.test(page.text);
  return ['the loft ends it, and the last page tells how it was done', over && told && facts.pass && facts.letter && facts.nathuMet && !facts.nathuDead, { facts, page }];
}

const ROAD = [pigeon, crossing, tail, courtyard, chase, gate, porters, sacks, well, innerGate, desk, letter, book, wayOut, loseThem, lastPage];
const game = await bootGame({ limit: 1500 });
try {
  await game.begin();
  await game.setInvulnerable(true);
  const k = { game, c: clerkPlay(game, SHOTS), q: qilaPlay(game) };
  const start = await game.gameTime();
  for (const part of ROAD) {
    const [name, ok, info] = await part(k);
    game.check(name, ok, info);
    console.log(`TIME ${part.name}: ${((await game.gameTime()) - start).toFixed(0)} s from the pigeon`);
    if (!ok) break;
  }
  game.check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
} catch (err) {
  game.check('the contract ran to the end', false, String(err));
} finally {
  process.exitCode = await game.finish();
}
