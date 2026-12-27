// The runner's chase, played with the player's own keys: caught on the run, caught after time lost, left to go, cut down,
// begun by striking Kesho down, and gone on with from its checkpoint.
// Run: node e2e/chase.e2e.mjs [run] [badly]   (both by default).
import { bootGame } from './harness.mjs';
import { atTheYard, chaseNow, giveChase, lift, ROAD } from './tools/chasePlay.mjs';

const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ['run', 'badly'];
/** A corner of ROAD on the bazaar's east roof, short of the alley. */
const SHORT_OF_THE_ALLEY = 15;

async function fresh(game) {
  await game.restart();
  await lift(game);
}

/** Waits, in game time, for the chase to say `pred`. */
async function chaseUntil(game, pred, seconds) {
  const end = (await game.gameTime()) + seconds;
  let now = await chaseNow(game);
  while (!pred(now) && (await game.gameTime()) < end) {
    await game.page.waitForTimeout(100);
    now = await chaseNow(game);
  }
  return now;
}

async function caughtOnTheRun(game) {
  const { check } = game;
  await lift(game);
  const cry = await chaseUntil(game, (s) => s.saying !== null, 3);
  const { text } = await game.table('/src/game/runnerLines.ts', 'CRY');
  check('lifting the pass, he cries out and the thing to do is catch him', cry.saying === text && cry.step === 'chase', cry);
  const kept = await chaseUntil(game, (s) => s.checkpoint !== null, 3);
  check('the chase is kept to go on from at once', /runner/.test(kept.checkpoint ?? ''), kept.checkpoint);
  const from = await game.gameTime();
  const run = await giveChase(game);
  const caught = await chaseNow(game);
  const seconds = (await game.gameTime()) - from;
  console.log(`TIME caught after ${seconds.toFixed(0)} s, corner ${run.leg} of ${ROAD.length}, at ${caught.runner}`);
  check('a man who free-runs after him catches him and has the letter', caught.letter && !caught.warned, { run, caught });
  const held = (await game.table('/src/game/runnerLines.ts', 'CATCH_TALK')).at(-1).until;
  const slip = await chaseUntil(game, (s) => !s.on, held + 3);
  check('then the contract goes on toward the qila', ['approach', 'enter'].includes(slip.step), slip); // 'enter' if caught out on the maidan
  await game.waitGame(0.5);
  const note = await game.run(() => document.querySelector('.kh-slip:not(.kh-hidden)')?.textContent ?? null);
  check('the letter is there to read', note === await game.table('/src/game/runnerLines.ts', 'LETTER'), note);
  await putTheLetterAway(game);
  await game.waitGame(6);
  const gone = await chaseNow(game);
  const walked = Math.hypot(gone.runner[0] - slip.runner[0], gone.runner[2] - slip.runner[2]);
  check('the letter read, he gets up and goes back the way he came', walked > 5, { from: slip.runner, to: gone.runner });
}

/** Where he stands now, what the screen says E will do, and what else lies on it. */
const screen = (game) => game.run(() => {
  const shown = (kind) => document.querySelector(`.${kind}:not(.kh-hidden)`)?.textContent ?? null;
  return { note: shown('kh-slip'), action: shown('kh-action'), lesson: shown('kh-lesson'), at: window.__khanjar.player.position.toArray() };
});

/** Up on the plank with people below him, the press that puts the letter away must not drop him on one of them. */
async function putTheLetterAway(game) {
  const up = await screen(game);
  game.check('E is offered to put it away, and no lesson lies over it', /Put it away/.test(up.action ?? '') && up.lesson === null, up);
  await game.page.keyboard.press('KeyE');
  await game.waitGame(1);
  const after = await screen(game);
  const moved = Math.hypot(...after.at.map((v, i) => v - up.at[i]));
  game.check('E puts it away and does nothing else', after.note === null && moved < 0.3, { after, moved });
}

async function caughtAfterALoss(game) {
  const { check } = game;
  await fresh(game);
  await giveChase(game, { road: ROAD.slice(0, SHORT_OF_THE_ALLEY + 1) });
  // What a fall costs: he stands, and the man goes on.
  await game.waitGame(6);
  await giveChase(game, { from: SHORT_OF_THE_ALLEY + 1 });
  const caught = await chaseNow(game);
  check('after six seconds lost he still catches him before the gate', caught.letter && !caught.warned, caught);
}

async function leftToGo(game) {
  const { check, run } = game;
  await fresh(game);
  const through = await chaseUntil(game, (s) => !s.on && s.warned, 90);
  check('never followed, he reaches the gate and Mukund is warned', through.warned && !through.letter, through);
  check('and the mission goes on to the west road', through.step === 'approach', through.step);
  const hall = await run(() => window.__khanjar.mission.hall.map((g) => ({ there: g.alive, at: g.position.toArray().map(Math.round) })));
  check('two more men stand in the hall', hall.length === 2 && hall.every((g) => g.there), hall);
}

async function diedInIt(game) {
  const { check, page } = game;
  await fresh(game);
  await chaseUntil(game, (s) => s.checkpoint !== null, 4);
  await game.waitGame(4);
  await game.setInvulnerable(false);
  await game.run(() => window.__khanjar.player.kill());
  await game.waitState('failed');
  await game.setInvulnerable(true);
  await game.waitGame(1.5);
  await page.keyboard.press('Enter');
  await game.waitState('stalk');
  const again = await chaseUntil(game, (s) => s.saying !== null, 4);
  check('dying in it, the chase begins again from his cry', again.on && again.saying !== null && again.runner[2] < -94, again);
  await giveChase(game);
  check('and can still be won', (await chaseNow(game)).letter, await chaseNow(game));
}

async function cutDown(game) {
  const { check, page } = game;
  await fresh(game);
  await chaseUntil(game, (s) => s.saying !== null, 3);
  await game.run(() => window.__khanjar.mission.trail.runner.body.kill());
  const dead = await chaseUntil(game, (s) => !s.on, 4);
  check('cut down, the chase is over and nobody is warned', !dead.on && !dead.warned && !dead.letter, dead);
  const at = await game.run(() => window.__khanjar.mission.trail.runner.body.position.toArray());
  // Along the roof from him: a step toward the yard would be off its edge.
  await game.run(([x, y, z]) => window.__khanjar.player.teleport(x + 1, y, z - 0.6, Math.PI), at);
  await game.waitGame(0.5);
  await page.keyboard.press('KeyE');
  const took = await chaseUntil(game, (s) => s.letter, 3);
  check('and the letter is taken from him', took.letter, took);
}

async function struckDownFirst(game) {
  const { check, page } = game;
  await game.restart();
  await atTheYard(game, { talked: false });
  await game.run(() => window.__khanjar.player.teleport(-22.8, 0, -90.4, Math.PI));
  await game.waitGame(0.5);
  await page.keyboard.press('KeyE');
  const on = await chaseUntil(game, (s) => s.on, 12);
  check('Kesho struck down in his yard, the runner goes up and is off without a word', on.on && on.saying === null, on);
  await page.keyboard.press('KeyE');
  await game.waitGame(0.5);
  check('the pass is still there to take from him', await game.run(() => window.__khanjar.mission.hasPass), await chaseNow(game));
}

const PLAYS = {
  run: [caughtOnTheRun, caughtAfterALoss],
  badly: [leftToGo, diedInIt, cutDown, struckDownFirst],
};
let failed = 0;
for (const part of PARTS) {
  const game = await bootGame({ limit: 600 });
  game.page.on('framenavigated', (frame) => frame === game.page.mainFrame() && console.log('NAVIGATED', new Date().toISOString()));
  try {
    await game.begin();
    await game.setInvulnerable(true);
    for (const play of PLAYS[part]) await play(game);
    game.check('no page errors', game.errors.length === 0, game.errors);
  } finally {
    failed += await game.finish();
  }
}
process.exitCode = failed;
