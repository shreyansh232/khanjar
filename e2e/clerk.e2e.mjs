// The clerk of the passes, played in real time: learning who he is, following him to his courtyard, hearing him and
// taking a pass, once from the street among people and once from the roofs, each unbroken from the start and timed; then
// doing it badly: going to the qila early, being seen, losing him, striking him down, and going on from a checkpoint.
// Run: node e2e/clerk.e2e.mjs [street] [roofs] [badly]   (all three by default). Pictures go to CLERK_SHOTS.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { bootGame, SHOTS } from './harness.mjs';
import { clerkPlay, COURT_LINES, PORTER_LINES } from './tools/clerkPlay.mjs';
import { shadow } from './tools/shadow.mjs';
import { travel } from './tools/travel.mjs';

const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ['street', 'roofs', 'badly'];
const PICTURES = process.env.CLERK_SHOTS ?? SHOTS;
mkdirSync(PICTURES, { recursive: true });
/** On the roof by the sarai gate, at the edge: from farther back the gate is out of sight. */
const OVER_THE_GATE = [24, 7, 3, Math.PI / 2];
/** Walks off the roof at the back of the passage: a run would carry him over the man's head. */
const INTO_THE_YARD = [{ to: [-22.8, -89], gait: 'walk', until: "p.position.y < 0.5 && p.mode === 'ground'" }];
const allHeard = (heard, lines) => lines.every((line) => heard.some((h) => line.test(h)));

/** Game seconds since the last lap, printed; scenes are not played time and do not count. */
function stopwatch(game) {
  let start;
  let last;
  return {
    async begin() { start = last = await game.gameTime(); },
    async lap(name) {
      const t = await game.gameTime();
      console.log(`TIME ${name}: ${(t - last).toFixed(0)} s, ${(t - start).toFixed(0)} s from the start`);
      last = t;
    },
  };
}

// --- From the street, among people ------------------------------------------------------------------------------------
async function street(t) {
  const { game, now, wait, picture } = t;
  const { check, page } = game;
  const clock = stopwatch(game);
  await clock.begin();
  const opening = await now();
  check('the contract opens on the high roof', opening.step === 'overlook', opening);
  const climbed = await t.climbAndSend();
  check('he climbs to the basket and lets the pigeon go', climbed.ok && (await now()).step === 'clerk', climbed);
  if ((await now()).step !== 'clerk') return;
  await clock.lap('start to pigeon');
  const slip = await wait((s) => s.slip !== null, 4);
  check('after the pigeon the thing to do is to find the clerk, and the slip says why', slip.step === 'clerk' && /clerk writes the passes/.test(slip.objective) && /gate wants a pass/.test(slip.slip ?? ''), slip);
  check('the marker is at the crossing', /The crossing/.test(slip.goal ?? ''), slip.goal);
  await picture('1-slip');

  const walked = await t.toThePorters('street');
  check('he comes down and walks up to the porters', walked.ok, walked);
  await wait((s) => s.heard !== null, 6);
  await picture('2-crossing', 0.2);
  const marked = await wait((s) => s.step === 'follow', 30);
  const { lines } = await t.recorded();
  check('the porters are heard out, every line', allHeard(lines, PORTER_LINES), lines);
  check('then the clerk is known, and the thing to do is follow him', marked.step === 'follow' && /Follow Kesho/.test(marked.objective) && /Kesho/.test(marked.goal ?? ''), marked);
  await picture('3-first-sight', 0.1);
  await clock.lap('pigeon to the clerk marked');

  // He stands where he listened, in the open and in the man's way.
  const pass = await shadow(page, { until: 'kesho.position.z < -8' });
  check('the man walks past him who listened, and into the bazaar, without minding him', pass.met && (await t.recorded()).doubt === 0, pass);
  const looking = await shadow(page, { until: "kesho.quarry.mode === 'warning'" });
  await picture('4-warning', 0.15);
  const round = await shadow(page, { until: "kesho.quarry.mode === 'looking'", seconds: 3 });
  await picture('5-look-round', 0.15);
  const bend = await shadow(page, { until: 'kesho.position.z < -36' });
  await picture('6-tail', 0.15);
  const end = await shadow(page);
  const legs = [pass, looking, round, bend, end];
  const { modes, doubt, lost } = await t.recorded();
  const arrived = await now();
  check('followed on foot he is never sure of Arman, and is never lost', doubt < 1 && !lost, { doubt, lost, farthest: Math.max(...legs.map((l) => l.farthest)) });
  check('he stops three times and looks round three times on the way', modes.filter((m) => m === 'stopped').length >= 3 && modes.filter((m) => m === 'looking').length >= 3, modes.join(' '));
  check('and he comes to his courtyard', arrived.mode === 'arrived' && arrived.step === 'courtyard', arrived);
  console.log(`tail: ran ${legs.reduce((sum, l) => sum + l.ran, 0).toFixed(1)} s of it, highest doubt ${doubt}`);
  await clock.lap('the tail');

  const door = await t.walkTo(-22.6, -86.4, 40);
  check('he walks to the door of the yard', door.out, door.trail);
  await wait((s) => s.heard !== null, 8);
  await picture('7-courtyard-door', 0.2);
  await wait((s) => s.objective?.startsWith('Lift'), 45);
  const court = (await t.recorded()).lines;
  check('from the door the talk is heard out, every line', allHeard(court, COURT_LINES), court);
  await picture('8-runner-goes', 0.1);
  const done = await now();
  check('then the thing to do is take a pass', /Lift the pass\. Come up behind Kesho\./.test(done.objective) && !done.hasPass, done);
  await t.closeOn(1.4);
  const offered = await wait((s) => /Lift the pass/.test(s.action ?? ''), 4);
  check('from behind him the pass can be lifted', /Lift the pass/.test(offered.action ?? ''), offered);
  await picture('9-lift', 0.3);
  await page.keyboard.press('KeyE');
  await clock.lap('courtyard to pass');
  await page.waitForTimeout(1500);
  const scene = await now();
  check('his father’s seal fills the picture', scene.scene === 'seal' && scene.hasPass, scene);
  await page.screenshot({ path: join(PICTURES, '10-seal.png') });
  await t.skipScene();
  const handedBack = await now();
  await page.keyboard.press('KeyE');
  await game.waitGame(0.6);
  check('a second press as play comes back does the man no harm, and no strike is offered', handedBack.strike === null && (await now()).alive, { handedBack, after: await now() });
  const off = await wait((s) => s.step === 'chase', 5);
  check('the runner has seen it: the thing to do is catch him', off.step === 'chase' && /Catch him before the gate/.test(off.objective), off);
  await t.speed(4); // the chase itself is chase.e2e's: here he is let go
  const after = await wait((s) => s.step === 'approach', 90);
  await t.speed(1);
  check('left to go, he is gone, and the west road is what is left', after.step === 'approach' && /west road/.test(after.objective) && after.mukund, after);
  check('and a fallen man would go on from there', (await wait((s) => s.checkpoint === 'the stolen pass', 8)).checkpoint === 'the stolen pass', (await now()).checkpoint);
}

// --- From the roofs ---------------------------------------------------------------------------------------------------
async function roofs(t) {
  const { game, now, wait, picture } = t;
  const { check, page } = game;
  const clock = stopwatch(game);
  await clock.begin();
  const climbed = await t.climbAndSend();
  check('he climbs to the basket and lets the pigeon go', climbed.ok && (await now()).step === 'clerk', climbed);
  if ((await now()).step !== 'clerk') return;
  await clock.lap('start to pigeon');
  const over = await t.toThePorters('roofs');
  check('he crosses the roofs to where the porters can be heard from above', over.ok && (await now()).me.y > 4, over);
  await wait((s) => s.heard !== null, 6);
  await picture('11-porters-from-above', 0.8);
  const marked = await wait((s) => s.step === 'follow', 30);
  const { lines } = await t.recorded();
  check('they are heard from the roof, and the clerk is known', marked.step === 'follow' && allHeard(lines, PORTER_LINES), lines);
  await clock.lap('pigeon to the clerk marked');

  let shot = false;
  const above = await t.followAbove(220, async (s) => {
    if (shot || s.leg < 5) return;
    shot = true;
    await picture('12-roof-tail', 0.6);
  });
  check('from the roofs he never sees Arman at all', above.doubt === 0 && !above.lost && above.s.mode === 'arrived', above);
  check('and there is nearly always a roof to watch him from', above.unseen < above.looks / 10, { unseen: above.unseen, looks: above.looks });
  await clock.lap('the tail');

  await t.at(-23, 7.4, -85.6, Math.PI); // at the roof's edge: farther back the yard is out of sight and hearing
  await wait((s) => s.heard !== null, 8);
  await picture('13-courtyard-from-above', 0.95);
  await wait((s) => s.objective?.startsWith('Lift'), 45);
  const court = (await t.recorded()).lines;
  check('the talk is heard from above too', allHeard(court, COURT_LINES), court);
  const down = await travel(page, INTO_THE_YARD, { seconds: 10 });
  await t.closeOn(1.4);
  const offered = await wait((s) => /Lift the pass/.test(s.action ?? ''), 4);
  await page.keyboard.press('KeyE');
  await clock.lap('courtyard to pass');
  await t.skipScene();
  const after = await wait((s) => s.step === 'chase', 5);
  check('he drops in behind the man and takes the pass, and the runner is off', down.ok && /Lift the pass/.test(offered.action ?? '') && after.hasPass && after.step === 'chase', { down, offered, after });
}

// --- Done badly -------------------------------------------------------------------------------------------------------
/** Comes upon him at the gate from the roof beside it, and waits until he is out on the road. */
async function markFromTheRoof({ at, wait }) {
  await at(...OVER_THE_GATE);
  const known = await wait((s) => s.step === 'follow', 4);
  await wait((s) => s.mode === 'walking', 8);
  return known;
}

/** To the qila before there is any pass: the contract stays where it is, and Mukund is not to be had. */
async function goEarly(t) {
  const { at, wait } = t;
  const { check } = t.game;
  await at(-100, 0, 0, -Math.PI / 2);
  const inside = await wait(() => false, 1.5);
  check('inside the qila without the pass, the contract stays with the clerk, and Mukund is not to be had', inside.step === 'clerk' && !inside.mukund && /clerk writes/.test(inside.objective), inside);
  await at(-151, 0, 19, -Math.PI / 2);
  const desk = await wait((s) => /desk is empty/i.test(s.toast ?? ''), 3);
  check('at the desk he is told why it is empty', /desk is empty/i.test(desk.toast ?? ''), desk);
}

async function seenAndLost(t) {
  const { at, speed, wait, picture, now } = t;
  const { check } = t.game;
  await speed(2);
  await at(6, 6, -6);
  await wait((s) => s.kesho.z < -18, 60);
  // Into his road, face to face.
  const before = await now();
  await at(before.kesho.x, 0, before.kesho.z - 6);
  const seen = await wait((s) => s.mode === 'aside', 8);
  check('seen, he says so and steps aside, and the corner says what to do', seen.mode === 'aside' && /Do I owe you/.test(seen.heard ?? '') && /Get out of his sight/.test(seen.objective) && seen.state === 'stalk', seen);
  await speed(1);
  await picture('14-seen', 0.15);
  await speed(2);
  await at(-6, 7, -20);
  const resumed = await wait((s) => s.mode === 'walking', 30);
  check('out of his sight, he goes on his way', resumed.mode === 'walking' && resumed.step === 'follow', resumed);

  // Right away from him: out on the maidan.
  await at(-62, 0, 0);
  const lost = await wait((s) => s.lost, 30);
  const told = await wait((s) => /lost him/.test(s.toast ?? ''), 2);
  check('losing him is told at once, and where he was going', lost.lost && /making for the well/.test(told.toast ?? ''), told);
  const waiting = await wait((s) => s.mode === 'stopped', 60);
  const still = await wait((s) => s.mode !== 'stopped', 12);
  check('he waits at his next stop, and the marker is there', still.mode === 'stopped' && /Kesho waits/.test(still.goal ?? '') && /Find Kesho/.test(still.objective), { waiting, still });
  await at(still.kesho.x + 1, 0, still.kesho.z + 2, Math.PI);
  const found = await wait((s) => !s.lost && s.mode !== 'stopped', 6);
  check('found again, he goes on', !found.lost, found);
}

async function fallOnTheWay({ wait, fallAndGoOn, now, game }) {
  const checkpoint = await wait((s) => s.checkpoint === 'Kesho’s last stop', 4);
  const button = await fallAndGoOn();
  const back = await now();
  game.check('after a fall he goes on from the last stop the man reached, not from the gate',
    checkpoint.checkpoint === 'Kesho’s last stop' && /last stop/.test(button) && back.step === 'follow' && back.kesho.z < -40, { button, back });
}

async function strikeHimDown(t) {
  const { at, speed, wait, now } = t;
  const { check, page, run, waitGame } = t.game;
  await wait((s) => s.mode === 'walking', 20);
  const k = (await now()).kesho;
  await at(k.x + 1.1, 0, k.z, -Math.PI / 2);
  await page.keyboard.press('KeyE');
  const down = await wait((s) => !s.alive, 6);
  check('he can be struck down, and then searched', !down.alive && /Search Kesho/.test(down.objective), down);
  const guards = () => run(() => {
    const { mission } = window.__khanjar;
    const body = mission.trail.kesho.position;
    return mission.guards.slice(0, 4).map((g) => Math.hypot(g.position.x - body.x, g.position.z - body.z));
  });
  const was = await guards();
  await speed(3);
  await waitGame(8);
  const are = await guards();
  check('which costs two street guards coming to look', was.filter((d, i) => d - are[i] > 5 || are[i] < 3).length >= 2, { was, are });
  const later = await wait((s) => s.runnerGone, 12);
  check('and the runner does not sit beside a dead man', later.runnerGone, later);
  await speed(1);
  await waitGame(1);
  const body = (await now()).kesho;
  await at(body.x + 1, 0, body.z, -Math.PI / 2);
  const search = await wait((s) => /Take the pass/.test(s.action ?? ''), 4);
  await page.keyboard.press('KeyE');
  await t.skipScene();
  const taken = await wait((s) => s.step === 'approach', 5);
  check('the pass is taken from his body', /Take the pass/.test(search.action ?? '') && taken.hasPass && taken.step === 'approach', taken);
}

/** A fall in the courtyard, after the talk: the talk is there to be heard again. */
async function fallInTheYard(t) {
  const { at, speed, wait, now } = t;
  const { check } = t.game;
  await t.again();
  await markFromTheRoof(t);
  await speed(3);
  await t.followAbove(220);
  const door = await wait((s) => s.checkpoint === 'the courtyard door', 6);
  await at(-22.6, 0, -86.2, Math.PI);
  await wait((s) => s.objective?.startsWith('Lift'), 45);
  await t.fallAndGoOn();
  const restored = await now();
  check('from the courtyard door he goes on with the talk still to hear', door.checkpoint === 'the courtyard door' && restored.step === 'courtyard' && restored.mode === 'arrived' && /Hear what they say/.test(restored.objective), restored);
  const before = (await t.recorded()).lines.length;
  await at(-22.6, 0, -86.2, Math.PI);
  await wait((s) => s.objective?.startsWith('Lift'), 45);
  const court = (await t.recorded()).lines.slice(before);
  check('and it is all there', allHeard(court, COURT_LINES), court);
}

async function badly(t) {
  await t.sendThePigeon();
  await goEarly(t);
  const known = await markFromTheRoof(t);
  t.game.check('come upon at the gate he is known without a word from anybody', known.step === 'follow', known);
  await seenAndLost(t);
  await fallOnTheWay(t);
  await strikeHimDown(t);
  await fallInTheYard(t);
}

const PLAYS = { street, roofs, badly };
let failed = 0;
for (const part of PARTS) {
  const game = await bootGame({ cutscenes: true, limit: 900 });
  const play = { game, ...clerkPlay(game, PICTURES) };
  // A page that reloads itself mid-run takes the suite's state with it: say when.
  game.page.on('framenavigated', (frame) => frame === game.page.mainFrame() && console.log('NAVIGATED', new Date().toISOString()));
  try {
    await game.begin();
    await play.skipScene();
    await game.setInvulnerable(true);
    await play.record();
    await PLAYS[part](play);
    game.check('no page errors', game.errors.length === 0, game.errors);
  } finally {
    failed += await game.finish();
  }
}
process.exitCode = failed;
