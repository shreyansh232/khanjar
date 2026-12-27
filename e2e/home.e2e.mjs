// Steps eleven and twelve, played: Zorawar in the way out and what he says there, the hunt in the city, the twenty
// seconds out of everyone's sight, the loft too early and in time, and falls on the way home.
// Run: node e2e/home.e2e.mjs [gate] [pass] [door] [beaten] [lose] [early] [fall]   (all by default).
import { bootGame } from './harness.mjs';
import { leaveFor } from './tools/leave.mjs';
import { qilaPlay } from './tools/qilaPlay.mjs';

const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ['gate', 'pass', 'door', 'beaten', 'lose', 'early', 'fall'];
const WEST = -Math.PI / 2;
/** In the ward 11 m from the gate, off the road: near enough to be hailed from it, too far to be set upon. */
const BY_THE_GATE = [-86, 0, 6];
/** In the ward a dozen metres from the drain. */
const BY_THE_DRAIN = [-100.5, 0, -13];
/** On the west road, in sight of the gate. */
const ON_THE_ROAD = [-55, 0, 0];
/** Far down the bazaar, out of the hunt's reach for as long as it takes. */
const IN_THE_CITY = [-12, 0, 0];

/** What the parts share: the kill, the captain, the bar, the drum and the loft. */
async function onTheWayHome(t) {
  const { game, at, listen, wait, now, eFromBehind, speed } = t;
  const { run } = game;
  const [seatX, seatZ] = (await game.table('/src/world/fortPalaceRooms.ts', 'HALL')).seat;
  const doors = await game.table('/src/game/captainRules.ts', 'DOORS');
  const lose = await game.table('/src/game/huntRules.ts', 'LOSE_SECONDS');
  const loft = await game.table('/src/world/layout.ts', 'SAFEHOUSE');
  const captainIndex = await t.manOf('captain');
  const lineOf = (pass) => run(async (pass) => (await import('/src/game/captainRules.ts')).captainLine(pass), pass);

  const captain = () => run((i) => {
    const g = window.__khanjar.mission.guards[i];
    return { x: g.position.x, y: g.position.y, z: g.position.z, alive: g.alive };
  }, captainIndex);
  const off = (who, door) => Math.hypot(who.x - doors[door].at.x, who.z - doors[door].at.z);
  const meter = () => run(() => {
    const el = document.querySelector('.kh-lost:not(.kh-hidden)');
    return el && { phase: el.dataset.phase, words: el.textContent, fill: parseFloat(el.querySelector('.kh-lost-fill').style.width) };
  });
  const named = () => run(() => [...document.querySelectorAll('.kh-marker-label, .kh-opportunity')]
    .some((el) => !el.closest('.kh-hidden') && /Zorawar/.test(el.textContent)));

  /** A fresh contract, then Mukund struck from behind in his hall with nobody to see it. */
  async function killUnseen({ before } = {}) {
    await game.restart();
    await game.givePass();
    await listen();
    await before?.();
    await game.waitGame(0.5);
    await at(seatX, 0, seatZ - 1);
    await eFromBehind('mukund');
    await game.waitState('escape', 8000);
  }

  /** Hurried to the drum: Zorawar has set out, and the screen has said for where. */
  async function untilHeSetsOut() {
    await speed(4);
    const told = await wait((s) => /makes for/.test(s.toast ?? ''), 45);
    await speed(1);
    return told.toast;
  }

  /** Waits until he is within a few paces of `door`; returns where he got to. */
  async function atDoor(door, seconds = 45) {
    const end = (await game.gameTime()) + seconds;
    let who = await captain();
    while (off(who, door) > 2 && (await game.gameTime()) < end) {
      await game.page.waitForTimeout(100);
      who = await captain();
    }
    return who;
  }

  /** The drum, then out on the west road until the hunt has him in sight. */
  async function seenOutside() {
    await killUnseen();
    await at(...BY_THE_GATE);
    await untilHeSetsOut();
    await game.setInvulnerable(true, { blind: false });
    await at(...ON_THE_ROAD, WEST);
    const end = (await game.gameTime()) + 45;
    let bar = await meter();
    while (bar?.phase !== 'seen' && (await game.gameTime()) < end) {
      await game.page.waitForTimeout(100);
      bar = await meter();
    }
    return bar;
  }

  const toTheLoft = () => at(loft.x, loft.y + 0.5, loft.z);
  return { ...t, lose, captain, off, meter, named, lineOf, killUnseen, untilHeSetsOut, atDoor, seenOutside, toTheLoft, now };
}

async function gate(t) {
  const { game, at, heard, lineOf, killUnseen, untilHeSetsOut, atDoor, off, captain, named } = t;
  const { check, page } = game;
  await killUnseen();
  await at(...BY_THE_GATE);
  const before = await captain();
  const toast = await untilHeSetsOut();
  check('at the drum the screen says he makes for the gate', /Zorawar.*makes for the gate/.test(toast ?? ''), toast);
  // A name is shown only for what is in view: turn to him, a little to one side of Arman's own back.
  const him = await captain();
  await at(...BY_THE_GATE, Math.atan2(him.x - BY_THE_GATE[0], him.z - BY_THE_GATE[2]) + 0.35);
  await game.waitGame(0.3);
  check('and his name stands over him', await named(), await captain());
  const there = await atDoor('gate');
  await game.waitGame(6);
  const line = await lineOf(false);
  check('he runs to it and stands in it', off(there, 'gate') < 2.5, { before, there });
  check('and says once that nobody came in by his gate', (await heard()).filter((l) => l === line).length === 1, await heard());

  await game.setInvulnerable(true, { blind: false });
  const past = await leaveFor(page, { x: -60, z: 0 }, { run: 'always', seconds: 60 });
  check('he can be run past in the gateway', past.out, past);
  await game.waitGame(12);
  const after = await captain();
  check('and comes out after him', after.x > -73.5, after);
}

async function pass(t) {
  const { game, at, heard, lineOf, killUnseen, untilHeSetsOut, atDoor, takeUp, holdKey, now } = t;
  const { check, page, run } = game;
  const stopsAt = await game.table('/src/game/porterRules.ts', 'STOPS_AT');
  /** In by the gate under a load on the pass (the sentry's scene, played by gates.e2e, counted as heard). */
  async function inByTheGate() {
    await run(() => {
      const { portering } = window.__khanjar.mission;
      portering.restore({ ...portering.snapshot(), heard: true });
    });
    await takeUp();
    await at(stopsAt + 1, 0, 0, WEST);
    await holdKey('KeyW', (s) => s.x < -84, 20);
    await page.keyboard.press('KeyE');
    await game.waitGame(1.5);
  }
  await killUnseen({ before: inByTheGate });
  const facts = await run(() => window.__khanjar.mission.facts);
  check('he is known to have come in by the gate on the pass', facts.pass && !(await now()).carrying, facts);
  await at(...BY_THE_GATE);
  await untilHeSetsOut();
  await atDoor('gate');
  await game.waitGame(6);
  check('the captain says he walked in with a dead man’s seal', (await heard()).includes(await lineOf(true)), await heard());
}

async function door(t) {
  const { game, at, killUnseen, untilHeSetsOut, atDoor, off } = t;
  const { check } = game;
  await killUnseen();
  await at(...BY_THE_DRAIN);
  const toast = await untilHeSetsOut();
  const drain = await atDoor('drain');
  check('near the drain he makes for the drain', /the drain/.test(toast ?? '') && off(drain, 'drain') < 2.5, { toast, drain });
  await at(...BY_THE_GATE);
  const gate = await atDoor('gate');
  check('turned back for the gate, he goes there too', off(gate, 'gate') < 2.5, gate);
}

async function beaten(t) {
  const { game, at, heard, lineOf, killUnseen, captain, named, meter, speed } = t;
  const { check, run } = game;
  const i = await t.manOf('captain');
  await killUnseen({ before: () => run((i) => window.__khanjar.mission.guards[i].kill(), i) });
  await at(...BY_THE_GATE);
  await speed(4);
  await game.waitGame(32);
  await speed(1);
  const line = await lineOf(false);
  check('dead, he has no line and no name', !(await captain()).alive && !(await heard()).includes(line) && !(await named()), await heard());
  await at(...ON_THE_ROAD, WEST);
  await game.waitGame(2);
  const hunting = await run(() => window.__khanjar.mission.guards.filter((g) => g.alive && g.aware).length);
  check('and the hunt goes on without him', (await meter()) !== null && hunting > 0, { hunting, bar: await meter() });
}

async function lose(t) {
  const { game, at, wait, seenOutside, meter, toTheLoft, speed, lose: seconds } = t;
  const { check } = game;
  const seen = await seenOutside();
  check('seen outside, the bar says so and is empty', seen?.phase === 'seen' && /They can see you/.test(seen.words) && seen.fill === 0, seen);
  await game.setInvulnerable(true);
  await at(...IN_THE_CITY);
  const from = await game.gameTime();
  await game.waitGame(seconds / 2);
  const half = await meter();
  check('out of their sight it fills', half?.phase === 'losing' && half.fill > 35 && half.fill < 75, half);
  await at(-86, 0, 6);
  await game.waitGame(3);
  check('back inside the walls the bar is put away', (await meter()) === null, await meter());
  await at(...ON_THE_ROAD, WEST);
  await game.waitGame(0.3);
  const again = await meter();
  check('out again, the count was not begun afresh', (again?.fill ?? 0) > half.fill, { half, again });
  const toast = await wait((s) => /lost them/i.test(s.toast ?? ''), seconds);
  const took = (await game.gameTime()) - from;
  const full = await meter();
  check('full, he is told to go home', full?.phase === 'lost' && /go home/.test(full.words) && /Go home/.test(toast.toast ?? ''), { full, toast: toast.toast });
  check(`it takes ${seconds} s out of sight`, took > seconds - 2 && took < seconds + 3, took.toFixed(1));
  await speed(1);
  await toTheLoft();
  check('then the loft ends it', await game.waitState('complete', 15_000), await game.missionState());
}

async function early(t) {
  const { game, seenOutside, toTheLoft, wait, lose: seconds, speed, now } = t;
  const { check } = game;
  await seenOutside();
  await game.setInvulnerable(true);
  const from = await game.gameTime();
  await toTheLoft();
  const told = await wait((s) => /Not yet/.test(s.toast ?? ''), 3);
  check('straight home with them behind, he is told not yet', /Not yet\. Do not lead them home\./.test(told.toast ?? ''), told.toast);
  await game.waitGame(9);
  check('once, and the contract is not over', !/Not yet/.test((await now()).toast ?? '') && (await game.missionState()) === 'escape', await now());
  await speed(2);
  const over = await game.waitState('complete', 40_000);
  await speed(1);
  const took = (await game.gameTime()) - from;
  check('the report comes when the bar is full', over && took > seconds - 2, took.toFixed(1));
}

async function fall(t) {
  const { game, at, wait, killUnseen, untilHeSetsOut, captain, meter, named, toTheLoft, speed, dieAndGoOn, now, lose: seconds } = t;
  const { check, run } = game;
  await killUnseen();
  await wait((s) => s.checkpoint !== null && /Mukund/.test(s.checkpoint), 6);
  await dieAndGoOn();
  const back = await now();
  check('a fall inside: he goes on from Mukund’s side, Zorawar alive', back.state === 'escape' && back.x < -128 && (await captain()).alive, back);

  await at(...BY_THE_GATE);
  await untilHeSetsOut();
  await at(...ON_THE_ROAD, WEST);
  const kept = await wait((s) => /outside the walls/.test(s.checkpoint ?? ''), 6);
  await dieAndGoOn();
  await game.waitGame(0.5);
  const road = await now();
  const bar = await meter();
  check('a fall outside: on from the west road with the hunt up and the bar empty',
    road.x > -73 && bar !== null && bar.fill < 15, { kept: kept.checkpoint, road, bar });
  await speed(2);
  await game.waitGame(seconds + 1);
  await speed(1);
  await toTheLoft();
  check('and from there he can get home', await game.waitState('complete', 15_000), await game.missionState());

  await game.restart();
  await game.waitGame(0.5);
  const round = await captain();
  check('started over, Zorawar is on his round, with no bar and no name',
    round.alive && round.x < -125 && (await meter()) === null && !(await named()), round);

  const i = await t.manOf('captain');
  await killUnseen({ before: () => run((i) => window.__khanjar.mission.guards[i].kill(), i) });
  await wait((s) => s.checkpoint !== null && /Mukund/.test(s.checkpoint), 6);
  await dieAndGoOn();
  check('killed before the fall, he stays dead after it', !(await captain()).alive, await captain());
}

const PLAYS = { gate, pass, door, beaten, lose, early, fall };
let failed = 0;
for (const part of PARTS) {
  const game = await bootGame({ limit: 420 });
  try {
    await game.begin();
    await game.setInvulnerable(true);
    await PLAYS[part](await onTheWayHome({ game, ...qilaPlay(game) }));
    game.check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  } catch (err) {
    game.check('the part ran to the end', false, String(err));
  } finally {
    failed += await game.finish();
  }
}
process.exitCode = failed;
