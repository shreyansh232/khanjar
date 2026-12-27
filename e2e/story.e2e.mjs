// End-to-end: the cutscenes. The prologue plays after Begin with play frozen and can be skipped; the pass shows his
// father's seal; the pigeon's flight names the gate; Rai Mukund's last words follow the kill; the report plays on the
// safehouse roof, once the hunt is lost, before the complete screen. Run with `node e2e/story.e2e.mjs`.
import { bootGame } from './harness.mjs';

const game = await bootGame({ cutscenes: true });
const { page, run, check, shot } = game;

const story = () => run(() => {
  const { story: s, mission, player } = window.__khanjar;
  return {
    playing: s.playing, shot: s.shot, seen: [...s.seen], state: mission.state,
    detection: mission.detection, x: player.position.x, z: player.position.z, mode: player.mode,
  };
});
const waitPlaying = (name, ms = 10_000) =>
  page.waitForFunction((n) => window.__khanjar.story.playing === n, name, { timeout: ms }).then(() => true, () => false);
const overlay = () => run(() => ({
  letterbox: document.querySelector('.kh-cine')?.dataset.active === 'true',
  hudHidden: document.body.dataset.cutscene === 'true',
  subtitle: !document.querySelector('.kh-subtitle')?.classList.contains('kh-hidden'),
  speaker: document.querySelector('.kh-speaker')?.textContent ?? '',
}));
/** Holds a key for `ms` of real time. */
async function hold(key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

/** Notes everything that is said from now until the ending is over. Called before it begins: on a busy machine a look from here misses the first line. */
const listen = () => run(() => {
  window.__told = [];
  let begun = false;
  const note = () => {
    const ending = window.__khanjar.story.playing === 'ending';
    begun ||= ending;
    if (ending) {
      const line = [document.querySelector('.kh-speaker'), document.querySelector('.kh-line')].map((el) => el?.textContent).join(': ');
      if (window.__told.at(-1) !== line) window.__told.push(line);
    }
    if (ending || !begun) requestAnimationFrame(note);
  };
  note();
});

/** Lets the ending run to the last page at four times its pace; returns everything that was said since `listen`, in order. */
async function playOut() {
  await run(() => { window.__khanjar.timeScale = 4; });
  await game.waitState('complete', 60_000);
  return run(() => { window.__khanjar.timeScale = 1; return window.__told.join(' | '); });
}

/** On the loft, at four times the pace, until nobody can still be behind him and the report begins. */
async function goHome() {
  await game.teleport(22, 7.2, 34);
  await run(() => { window.__khanjar.timeScale = 4; });
  const begun = await waitPlaying('ending', 30_000); // the hunt is lost after 20 s of play unseen (huntRules.ts)
  await run(() => { window.__khanjar.timeScale = 1; });
  return begun;
}

/** Stands him behind Mukund, who sits facing north in the dark hall, and strikes. */
async function strikeMukund() {
  await run(() => {
    const { player, mission: { target } } = window.__khanjar;
    player.teleport(target.position.x, 0, target.position.z - 1, 0);
  });
  await page.waitForTimeout(150);
  await page.keyboard.press('KeyE');
}

/** E with the mark a metre ahead and a guard at 1.2 m, mid-swing; then what the 4 s of play after the scene bring. */
async function killBeforeGuard(skip) {
  await game.givePass();
  await game.waitGame(0.2);
  await run(() => {
    const { player, mission: { guards: [guard], target } } = window.__khanjar;
    player.teleport(0, 0, -32, 0);
    target.update = () => undefined;
    target.position.set(0, 0, -31);
    guard.fighter.beginAttack = () => false;
    guard.provoke({ x: 0, z: -32 });
    window.__onFrame = () => guard.position.set(1.2, 0, -32);
  });
  await page.waitForFunction(() => window.__khanjar.mission.combat.inFight, null, { timeout: 5000 }).catch(() => undefined);
  const inFight = await run(() => {
    const { mission: { combat, guards: [guard] } } = window.__khanjar;
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
    delete guard.fighter.beginAttack;
    guard.fighter.beginAttack();
    key('keydown');
    window.__onFrame = () => { key('keyup'); window.__onFrame = undefined; };
    return combat.inFight;
  });
  await waitPlaying('kill', 20_000);
  const watched = run(() => new Promise((done) => {
    const { mission } = window.__khanjar;
    delete mission.target.update;
    const seen = { atGrace: null, fightAt: null };
    let quiet = false; // `inFight` still reads true from before the scene until the first frame is over
    let from = null;
    window.__onFrame = () => { // only play frames come here, so the first one is the first after the scene
      window.__khanjar.timeScale = 1;
      const since = window.__gameTime - (from ??= window.__gameTime);
      if (since >= 1.5) seen.atGrace ??= mission.combat.health;
      if (!mission.combat.inFight) quiet = true;
      else if (quiet) seen.fightAt ??= +since.toFixed(2);
      if (since < 4) return;
      window.__onFrame = undefined;
      done(seen);
    };
  }));
  if (skip) await page.keyboard.press('Escape');
  else await run(() => { window.__khanjar.timeScale = 4; });
  return { inFight, ...(await watched) };
}

try {
  // Prologue: plays straight after Begin, letterboxed, with the HUD hidden and play frozen.
  await game.begin();
  check('prologue plays after Begin', await waitPlaying('prologue', 5000), await story());
  // The seal comes down before anyone speaks.
  await page.waitForFunction(() => !document.querySelector('.kh-subtitle')?.classList.contains('kh-hidden'), null, { timeout: 8000 }).catch(() => undefined);
  const opening = await overlay();
  check('letterbox up, HUD hidden, subtitle shown', opening.letterbox && opening.hudHidden && opening.subtitle, opening);
  await shot('s01-prologue.png');
  const before = await story();
  await hold('KeyW', 800);
  const after = await story();
  check('play is frozen during a scene', Math.hypot(after.x - before.x, after.z - before.z) < 0.01 && after.detection === 0,
    { before, after });
  // The lines that carry the opening, in order: his father's question, his last words, the name, what is wanted and where.
  await run(() => {
    window.__lines = [];
    const text = document.querySelector('.kh-line');
    new MutationObserver(() => window.__lines.push(text.textContent)).observe(text, { childList: true, characterData: true, subtree: true });
    window.__khanjar.timeScale = 6;
  });
  const carrying = ['can he take it back', 'I am right behind you', 'Rai Mukund. He sells marble', 'Bring me his book', 'Nobody goes in without his paper'];
  // Slowed on the very frame the last of them comes, or the scene can end before the tap is tried.
  const sent = await page.waitForFunction((words) => {
    if (!window.__lines.some((l) => l.includes(words))) return false;
    window.__khanjar.timeScale = 0.1;
    return true;
  }, carrying.at(-1), { timeout: 90_000 }).then(() => true, () => false);
  await shot('s01b-prologue-fort.png');
  const lines = await run(() => window.__lines);
  const order = carrying.map((words) => lines.findIndex((l) => l.includes(words)));
  check('the opening asks his father’s question, gives the name and says where the man is', sent && order.every((at, i) => at > (order[i - 1] ?? -1)), { order, lines: lines.length });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check('a tap does not skip', (await story()).playing === 'prologue');
  await run(() => { window.__khanjar.timeScale = 1; });
  await hold('Enter', 1000);
  const skipped = await story();
  check('holding Enter skips the prologue', skipped.playing === null && skipped.state === 'stalk', skipped);
  await page.waitForTimeout(1200);
  const resumed = await overlay();
  check('HUD back and letterbox gone after the scene', !resumed.letterbox && !resumed.hudHidden, resumed);
  check('guards do not see the player right after a scene', (await story()).detection === 0);

  // The pass shows the seal it carries, once; only with it is Rai Mukund at his desk.
  await game.setInvulnerable(true);
  await game.givePass();
  check('with the pass, his father’s seal is shown', await waitPlaying('seal', 5000), await story());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // What is done on the way: the pigeon goes up and the cells are opened.
  const beside = (what) => run(async (what) => {
    const { FORT_PLAN } = await import('/src/world/fortPlan.ts');
    const { cells } = FORT_PLAN;
    const [x, y, z, yaw] = { pigeon: [-26, 8, -21.4, 0], cells: [cells.door[0], 0, cells.door[1] + 2, Math.PI] }[what];
    window.__khanjar.player.teleport(x, y, z, yaw);
  }, what);
  await beside('pigeon');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyE');
  check('the pigeon’s flight plays when she is let go', await waitPlaying('pigeon', 4000), await story());
  const pins = () => [...document.querySelectorAll('.kh-pin')].filter((p) => Number(p.style.opacity) > 0.5).map((p) => p.textContent).join();
  await page.waitForFunction(pins, null, { timeout: 30_000 }).catch(() => {});
  const named = await run(pins);
  await shot('s06-pigeon.png');
  check('what she passes is named in the picture', named === 'The gate', named);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await beside('cells');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE');

  // Last words: the strike, then the kill scene while the contract turns to escape.
  await strikeMukund();
  check('kill scene plays after the strike', await waitPlaying('kill', 20_000), await story());
  check('the contract is in escape during the kill scene', (await story()).state === 'escape');
  await page.waitForFunction(() => window.__khanjar.story.shot >= 1, null, { timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(1200);
  await shot('s03-kill-scene.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const escaped = await story();
  check('Esc skips the kill scene back into escape', escaped.playing === null && escaped.state === 'escape'
    && escaped.mode !== 'dead', escaped);

  // The book is on the body; with it the report turns on what it says.
  await run(() => { const { player, mission: { target } } = window.__khanjar; player.teleport(target.position.x, 0, target.position.z - 1, 0); });
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  const deeds = await run(() => [...window.__khanjar.mission.deeds]);
  check('the cells are open and the book is taken from him', deeds.includes('cells') && deeds.includes('ledger'), deeds);

  // The report: on the safehouse roof, before the complete screen.
  await listen();
  check('ending plays on the safehouse roof, once the hunt is lost', await goHome(), await story());
  check('ending plays before complete', (await story()).state === 'escape');
  check('complete screen hidden during the ending', !(await page.locator('#restart').isVisible()));
  await page.waitForTimeout(2000);
  await shot('s04-ending.png');
  const told = await playOut();
  check('complete after the ending plays out', (await story()).state === 'complete', await story());
  check('the report turns on what he did: the mason from the cells, the pages of the book',
    /The mason: .*Saltpetre, huzoor/.test(told) && /Gunpowder, and his seal.*And no seal/.test(told), told.slice(0, 200));
  await page.waitForTimeout(800);
  check('complete screen shown', await page.locator('#restart').isVisible());
  await shot('s05-complete.png');

  // A restart does not replay the prologue.
  await page.click('#restart');
  await game.waitState('stalk', 5000);
  await page.waitForTimeout(500);
  check('restart does not replay the prologue', (await story()).playing === null);

  // The same evening with nothing done on the way.
  await game.givePass();
  await page.waitForTimeout(300);
  await strikeMukund();
  await waitPlaying('kill', 20_000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await listen();
  await goHome();
  const bare = await playOut();
  check('without them nobody has come, and the book is Ghazanfar’s',
    !/The bird|The mason|Gunpowder, and/.test(bare) && /They were too close\. I left it/.test(bare) && /Then Ghazanfar has it by now/.test(bare) && /He asked me too/.test(bare), bare.slice(0, 200));
  // Killed in front of his guard: the scene takes nothing from the fight, and there is a moment before it goes on.
  await page.click('#restart');
  await game.setInvulnerable(false);
  for (const ending of ['skipped', 'played out']) {
    await game.restart();
    const after = await killBeforeGuard(ending === 'skipped');
    check(`last words ${ending}: unhurt for 1.5 s, then his guard is on him again within 4 s`,
      // The floor allows for a first play frame 0.2 s long, still at the scene's pace.
      after.inFight && after.atGrace === 100 && after.fightAt >= 1.2 && after.fightAt <= 4, after);
  }
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  process.exit((await game.finish()) ? 1 : 0);
}
