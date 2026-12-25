// The clerk of the passes, played in real time: learning who he is, following him to his courtyard, hearing him and
// taking a pass, once from the street among people and once from the roofs; then doing it badly: being seen, losing
// him, striking him down, and going on from a checkpoint.
// Run: node e2e/clerk.e2e.mjs [street] [roofs] [badly]   (all three by default). Pictures go to CLERK_SHOTS.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { bootGame, SHOTS } from './harness.mjs';
import { leaveFor } from './tools/leave.mjs';
import { shadow } from './tools/shadow.mjs';

const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ['street', 'roofs', 'badly'];
const PICTURES = process.env.CLERK_SHOTS ?? SHOTS;
mkdirSync(PICTURES, { recursive: true });

const PORTER_LINES = [/carried stone/, /one too many/, /who writes the paper/, /White coat, red bag/];
const COURT_LINES = [/Six passes/, /You wrote salt/, /The other word/, /at his desk tonight/, /take him his letter/, /where do I take it/, /lit a lamp/];
/** On the roof by the sarai gate, at the edge: from farther back the gate is out of sight. */
const OVER_THE_GATE = [24, 7, 3, Math.PI / 2];

const game = await bootGame({ cutscenes: true, limit: 900 });
const { check, page, run } = game;
// A page that reloads itself mid-run takes the suite's state with it: say when.
page.on('framenavigated', (frame) => frame === page.mainFrame() && console.log('NAVIGATED', new Date().toISOString()));

const now = () => run(() => {
  const text = (selector) => {
    const el = document.querySelector(selector);
    return el && !el.closest('.kh-hidden') && !el.classList.contains('kh-hidden') ? el.textContent.trim() : null;
  };
  const { mission, story, player } = window.__khanjar;
  const k = mission.trail.kesho;
  return {
    step: mission.step, state: mission.state, kesho: { x: k.position.x, z: k.position.z }, mode: k.quarry.mode, leg: k.quarry.leg, doubt: k.doubt, lost: k.lost,
    alive: k.alive, objective: text('.kh-objective p'), heard: text('.kh-overheard'), toast: text('.kh-toast'), slip: text('.kh-slip'), action: text('.kh-action'),
    goal: document.querySelector('.kh-safehouse:not(.kh-hidden) .kh-marker-label')?.textContent ?? null, hasPass: mission.hasPass,
    checkpoint: mission.checkpoint, scene: story.playing, mukund: mission.target.present, me: { x: player.position.x, y: player.position.y, z: player.position.z },
  };
});
const at = (x, y, z, yaw = 0) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
const speed = (n) => run((n) => { window.__khanjar.timeScale = n; }, n);
/** Waits (game time) until `pred(now())` holds, noting every line overheard on the way. */
async function wait(pred, seconds, heard = []) {
  const end = (await game.gameTime()) + seconds;
  let s = await now();
  while (!pred(s) && (await game.gameTime()) < end) {
    if (s.heard && s.heard !== heard.at(-1)) heard.push(s.heard);
    await page.waitForTimeout(100);
    s = await now();
  }
  if (s.heard && s.heard !== heard.at(-1)) heard.push(s.heard);
  return s;
}
const allHeard = (heard, lines) => lines.every((line) => heard.some((h) => line.test(h)));
/** Turns the view to Kesho (from `dip` above) and takes the picture. */
async function picture(name, dip = 0.25) {
  await run((dip) => {
    const { player, mission } = window.__khanjar;
    const k = mission.trail.kesho.position;
    player.camera.yaw = Math.atan2(k.x - player.position.x, k.z - player.position.z);
    player.camera.pitch = dip;
  }, dip);
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(PICTURES, `${name}.png`), timeout: 60_000 });
}
async function skipScene() {
  await page.waitForTimeout(400);
  while ((await now()).scene) {
    await page.keyboard.down('Enter');
    await page.waitForTimeout(1600);
    await page.keyboard.up('Enter');
    await page.waitForTimeout(300);
  }
}
const walkTo = (x, z, seconds = 30) => leaveFor(page, { x, z }, { run: 'never', seconds });
/** Walks him straight at Kesho with his own key until he is within `reach` of him. */
const closeOn = (reach) => run((reach) => new Promise((done) => {
  const { player, mission } = window.__khanjar;
  const to = mission.trail.kesho.position;
  const keys = player.ctx.input.down;
  const end = window.__gameTime + 8;
  window.__onFrame = () => {
    player.camera.yaw = Math.atan2(to.x - player.position.x, to.z - player.position.z);
    const near = Math.hypot(to.x - player.position.x, to.z - player.position.z) <= reach;
    keys[near ? 'delete' : 'add']('KeyW');
    if (!near && window.__gameTime < end) return;
    keys.delete('KeyW');
    window.__onFrame = undefined;
    done(near);
  };
}), reach);
async function sendThePigeon() {
  await at(-27.2, 8, -21.2);
  await game.waitGame(0.5);
  await page.keyboard.press('KeyE');
  await skipScene();
}
/** Lets him fall for good and takes what the end page offers; returns the words on the button. */
async function fallAndGoOn() {
  await speed(1);
  await run(() => window.__realKill());
  await game.waitState('failed');
  await page.waitForTimeout(1300);
  const offered = await page.locator('#resume').textContent();
  await page.click('#resume');
  await game.waitState('stalk');
  await game.waitGame(0.5);
  return offered;
}
/** A fresh attempt: the overlook is known by now, so the contract opens on the clerk. */
async function again() {
  await game.restart();
  await skipScene();
  await game.waitGame(0.3);
}
/** Comes upon him at the gate from the roof beside it, and waits until he is out on the road. */
async function markFromTheRoof() {
  await at(...OVER_THE_GATE);
  await wait((s) => s.step === 'follow', 4);
  return wait((s) => s.mode === 'walking', 8);
}
/**
 * Stands Arman on a roof he can watch Kesho from, moving him only when the one he is on has lost the man; false if no
 * roof within reach can see him just now.
 */
const watchFromARoof = () => run(() => {
  const { player, mission, collision } = window.__khanjar;
  const k = mission.trail.kesho.position;
  const Point = k.constructor;
  const sees = (x, y, z) => collision.lineOfSight(new Point(x, y + 1.6, z), new Point(k.x, k.y + 1.2, k.z));
  const { x: px, y: py, z: pz } = player.position;
  if (player.onRoof && Math.hypot(k.x - px, k.z - pz) < 18 && sees(px, py, pz)) return true;
  for (let reach = 4; reach <= 16; reach++) {
    for (let i = 0; i < 24; i++) {
      const bearing = (i / 24) * Math.PI * 2;
      const x = k.x + Math.sin(bearing) * reach;
      const z = k.z + Math.cos(bearing) * reach;
      const y = collision.groundAt(x, z, 20, 0.3);
      if (y < 5 || !sees(x, y, z)) continue;
      player.teleport(x, y, z, bearing + Math.PI);
      return true;
    }
  }
  return false;
});
/** Follows him over the roofs until he is in his yard; `unseen` counts the looks on which no roof could see him. */
async function followAbove(seconds, each) {
  const worst = { doubt: 0, lost: false, looks: 0, unseen: 0 };
  const end = (await game.gameTime()) + seconds;
  let s = await now();
  while (s.mode !== 'arrived' && (await game.gameTime()) < end) {
    worst.looks++;
    if (!(await watchFromARoof())) worst.unseen++;
    await page.waitForTimeout(400);
    s = await now();
    worst.doubt = Math.max(worst.doubt, s.doubt);
    worst.lost ||= s.lost;
    await each?.(s);
  }
  return { ...worst, s };
}
async function liftFromBehind() {
  await at(-22.8, 0, -90.2, Math.PI);
  const offered = await wait((s) => /Lift the pass/.test(s.action ?? ''), 4);
  return offered;
}

// --- From the street, among people ------------------------------------------------------------------------------------
async function street() {
  const opening = await now();
  check('the contract opens on the high roof', opening.step === 'overlook', opening);
  await sendThePigeon();
  const started = await game.gameTime();
  const slip = await wait((s) => s.slip !== null, 4);
  check('after the pigeon the thing to do is to find the clerk, and the slip says why', slip.step === 'clerk' && /clerk writes the passes/.test(slip.objective) && /gate wants a pass/.test(slip.slip ?? ''), slip);
  check('the marker is at the crossing', /The crossing/.test(slip.goal ?? ''), slip.goal);
  await picture('1-slip');

  await at(-100, 0, 0, -Math.PI / 2);
  const inside = await wait(() => false, 1.5);
  check('inside the qila without the pass, the contract stays with the clerk, and Mukund is not to be had', inside.step === 'clerk' && !inside.mukund && /clerk writes/.test(inside.objective), inside);
  await at(-151, 0, 19, -Math.PI / 2);
  const desk = await wait((s) => /desk is empty/i.test(s.toast ?? ''), 3);
  check('at the desk he is told why it is empty', /desk is empty/i.test(desk.toast ?? ''), desk);

  await at(1, 0, -14);
  await game.waitGame(0.3);
  const walked = await walkTo(3.6, 1.2, 25);
  check('he walks up to the crossing', walked.out, walked.trail);
  // In among the two of them: there he is one of the crowd.
  await walkTo(5.3, 2.4, 8);
  const heard = [];
  await wait((s) => s.heard !== null, 6, heard);
  await picture('2-crossing', 0.2);
  const marked = await wait((s) => s.step === 'follow', 30, heard);
  check('the porters are heard out, every line', allHeard(heard, PORTER_LINES), heard);
  check('then the clerk is known, and the thing to do is follow him', marked.step === 'follow' && /Follow Kesho/.test(marked.objective) && /Kesho/.test(marked.goal ?? ''), marked);
  await picture('3-first-sight', 0.1);

  const pass = await shadow(page, { until: "kesho.position.z < -8" });
  check('he walks past the porters and into the bazaar without finding Arman out among them', pass.met && pass.doubt === 0, pass);
  const looking = await shadow(page, { until: "kesho.quarry.mode === 'warning'" });
  await picture('4-warning', 0.15);
  const round = await shadow(page, { until: "kesho.quarry.mode === 'looking'", seconds: 3 });
  await picture('5-look-round', 0.15);
  const bend = await shadow(page, { until: 'kesho.position.z < -36' });
  await picture('6-tail', 0.15);
  const end = await shadow(page);
  const legs = [pass, looking, round, bend, end];
  const modes = legs.flatMap((l) => l.modes);
  const doubt = Math.max(...legs.map((l) => l.doubt));
  const tail = (await game.gameTime()) - started;
  const arrived = await now();
  check('followed on foot he is never sure of Arman, and is never lost', doubt < 1 && !legs.some((l) => l.lost), { doubt, farthest: Math.max(...legs.map((l) => l.farthest)) });
  check('he stops three times and looks round on the way', modes.filter((m) => m === 'stopped').length >= 3 && modes.filter((m) => m === 'looking').length >= 3, modes.join(' '));
  check('and he comes to his courtyard', arrived.mode === 'arrived' && arrived.step === 'courtyard', arrived);
  console.log(`TIME pigeon to courtyard ${tail.toFixed(0)} s; ran ${legs.reduce((sum, l) => sum + l.ran, 0).toFixed(1)} s of it`);

  const door = await walkTo(-22.6, -86.4, 40);
  check('he walks to the door of the yard', door.out, door.trail);
  const court = [];
  await wait((s) => s.heard !== null, 8, court);
  await picture('7-courtyard-door', 0.2);
  await wait((s) => s.objective?.startsWith('Lift'), 45, court);
  check('from the door the talk is heard out, every line', allHeard(court, COURT_LINES), court);
  await picture('8-runner-goes', 0.1);
  const done = await now();
  check('then the thing to do is take a pass', /Lift the pass/.test(done.objective) && !done.hasPass, done);
  await closeOn(1.4);
  const offered = await wait((s) => /Lift the pass/.test(s.action ?? ''), 4);
  check('from behind him the pass can be lifted', /Lift the pass/.test(offered.action ?? ''), offered);
  await picture('9-lift', 0.3);
  await page.keyboard.press('KeyE');
  const scene = await (async () => { await page.waitForTimeout(1500); return now(); })();
  check('his father’s seal fills the picture', scene.scene === 'seal' && scene.hasPass, scene);
  await page.screenshot({ path: join(PICTURES, '10-seal.png') });
  const total = (await game.gameTime()) - started;
  await skipScene();
  const after = await wait((s) => s.step === 'approach', 5);
  check('with the pass, the west road', after.step === 'approach' && /west road/.test(after.objective) && after.mukund, after);
  check('and a fallen man would go on from there', (await wait((s) => s.checkpoint === 'the stolen pass', 8)).checkpoint === 'the stolen pass', (await now()).checkpoint);
  console.log(`TIME pigeon to pass, on foot: ${total.toFixed(0)} s`);
}

// --- From the roofs ---------------------------------------------------------------------------------------------------
async function roofs() {
  await again();
  const opening = await now();
  check('a new attempt opens on the clerk, for one who has seen the qila', opening.step === 'clerk' && !opening.hasPass && !opening.mukund && opening.mode === 'waiting', opening);
  const started = await game.gameTime();
  const out = await markFromTheRoof();
  check('come upon at the gate he is known without a word from anybody', out.step === 'follow', out);
  await picture('11-from-the-roof', 0.6);
  let shot = false;
  const above = await followAbove(220, async (s) => {
    if (shot || s.leg < 5) return;
    shot = true;
    await picture('12-roof-tail', 0.6);
  });
  check('from the roofs he never sees Arman at all', above.doubt === 0 && !above.lost && above.s.mode === 'arrived', above);
  check('and there is nearly always a roof to watch him from', above.unseen < above.looks / 10, { unseen: above.unseen, looks: above.looks });
  console.log(`TIME gate to courtyard, from the roofs: ${((await game.gameTime()) - started).toFixed(0)} s`);
  await at(-23, 7.4, -85.6, Math.PI);
  const court = [];
  await wait((s) => s.heard !== null, 8, court);
  await picture('13-courtyard-from-above', 0.95);
  await wait((s) => s.objective?.startsWith('Lift'), 45, court);
  check('the talk is heard from above too', allHeard(court, COURT_LINES), court);
  const offered = await liftFromBehind();
  await page.keyboard.press('KeyE');
  const after = await wait((s) => s.step === 'approach', 5);
  check('and the pass is taken', /Lift the pass/.test(offered.action ?? '') && after.hasPass && after.step === 'approach', after);
}

// --- Done badly -------------------------------------------------------------------------------------------------------
async function badly() {
  await again();
  await markFromTheRoof();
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

  // A fall, and going on from the sarai gate.
  const checkpoint = await wait((s) => s.checkpoint === 'the sarai gate', 2);
  const button = await fallAndGoOn();
  const back = await now();
  check('after a fall he goes on from the gate, and Kesho is put back with him', checkpoint.checkpoint === 'the sarai gate' && /the sarai gate/.test(button) && back.step === 'follow' && back.kesho.x > 0, { button, back });

  // Struck down in the street.
  await wait((s) => s.mode === 'walking', 10);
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
  await game.waitGame(8);
  const are = await guards();
  check('which costs two street guards coming to look', was.filter((d, i) => d - are[i] > 5 || are[i] < 3).length >= 2, { was, are });
  await speed(1);
  await game.waitGame(1);
  const body = (await now()).kesho;
  await at(body.x + 1, 0, body.z, -Math.PI / 2);
  const search = await wait((s) => /Take the pass/.test(s.action ?? ''), 4);
  await page.keyboard.press('KeyE');
  await skipScene();
  const taken = await wait((s) => s.step === 'approach', 5);
  check('the pass is taken from his body', /Take the pass/.test(search.action ?? '') && taken.hasPass && taken.step === 'approach', taken);

  // A fall in the courtyard, after the talk: the talk is there to be heard again.
  await again();
  await markFromTheRoof();
  await speed(3);
  await followAbove(220);
  const door = await wait((s) => s.checkpoint === 'the courtyard door', 6);
  await at(-22.6, 0, -86.2, Math.PI);
  await wait((s) => s.objective?.startsWith('Lift'), 45);
  await fallAndGoOn();
  const restored = await now();
  check('from the courtyard door he goes on with the talk still to hear', door.checkpoint === 'the courtyard door' && restored.step === 'courtyard' && restored.mode === 'arrived' && /Hear what they say/.test(restored.objective), restored);
  const court = [];
  await at(-22.6, 0, -86.2, Math.PI);
  await wait((s) => s.objective?.startsWith('Lift'), 45, court);
  check('and it is all there', allHeard(court, COURT_LINES), court);
}

try {
  await page.click('#start');
  await game.waitState('stalk');
  await skipScene();
  await run(() => {
    const p = window.__khanjar.player;
    const update = p.update.bind(p);
    window.__gameTime = 0;
    p.update = (dt) => { window.__gameTime += dt; update(dt); window.__onFrame?.(); };
  });
  await game.setInvulnerable(true);
  if (PARTS.includes('street')) await street();
  else {
    await sendThePigeon();
  }
  if (PARTS.includes('roofs')) await roofs();
  if (PARTS.includes('badly')) await badly();
  check('no page errors', game.errors.length === 0, game.errors);
} finally {
  process.exitCode = await game.finish();
}
